/**
 * Append-only, hash-chained audit storage in a separate `audit.db`.
 * Same SQLite conventions as checkpoint.db/team.db/verify.db. Writes run
 * inside `BEGIN IMMEDIATE` transactions that read the chain head and
 * insert atomically, so concurrent writers cannot fork the chain.
 * Updates/deletes are not exposed by this store.
 */
import { chmodSync, existsSync, mkdirSync, statSync } from "node:fs"
import { basename, dirname, join } from "node:path"
import { createHash } from "node:crypto"
import { CONNECTION_PRAGMAS, LATEST_SCHEMA_VERSION, MIGRATIONS } from "./schema.js"
import type { AuditQuery, AuditRecord, ChainVerification } from "./types.js"

interface StatementLike {
  run: (...params: ReadonlyArray<unknown>) => { changes?: number | bigint }
  get: (...params: ReadonlyArray<unknown>) => unknown
  all: (...params: ReadonlyArray<unknown>) => unknown[]
}

interface DriverLike {
  exec: (sql: string) => void
  prepare: (sql: string) => StatementLike
  close: () => void
}

const INTEGRITY_CHECK_MAX_BYTES = 64 * 1024 * 1024
const GENESIS = "GENESIS"

function nz(value: unknown): string | number | bigint | null {
  if (value === undefined || value === null) return null
  if (typeof value === "boolean") return value ? 1 : 0
  if (typeof value === "string" || typeof value === "number" || typeof value === "bigint") return value
  return String(value)
}

function sleepSync(ms: number): void {
  try {
    const sab = new SharedArrayBuffer(4)
    Atomics.wait(new Int32Array(sab), 0, 0, ms)
  } catch {
    /* busy_timeout still applies */
  }
}

function isBusy(error: unknown): boolean {
  return /SQLITE_BUSY|database is locked|database table is locked/i.test(
    error instanceof Error ? error.message : String(error),
  )
}

function isMemoryPath(dbPath: string): boolean {
  return dbPath === ":memory:" || dbPath.startsWith("file::memory:")
}

export function nowIso(): string {
  return new Date().toISOString()
}

function canonicalRecord(record: Omit<AuditRecord, "prevHash" | "hash" | "seq">, prevHash: string): string {
  // seq is assigned by SQLite at insert time, after hashing; the chain
  // commits to content + linkage, and ordering comes from seq itself.
  return JSON.stringify({
    id: record.id,
    timestamp: record.timestamp,
    category: record.category,
    action: record.action,
    actor: record.actor,
    actorRole: record.actorRole,
    sessionID: record.sessionID,
    teamID: record.teamID,
    target: record.target,
    permission: record.permission,
    decision: record.decision,
    result: record.result,
    reason: record.reason,
    relatedID: record.relatedID,
    prevHash,
  })
}

export function recordHash(record: Omit<AuditRecord, "prevHash" | "hash" | "seq">, prevHash: string): string {
  return createHash("sha256").update(canonicalRecord(record, prevHash)).digest("hex")
}

async function openDriver(dbPath: string, readOnly: boolean): Promise<DriverLike> {
  try {
    const mod = (await import("node:sqlite")) as {
      DatabaseSync: new (path: string, options?: { readOnly?: boolean }) => DriverLike
    }
    return new mod.DatabaseSync(dbPath, readOnly ? { readOnly: true } : undefined)
  } catch (nodeError) {
    try {
      const mod = (await import("bun:sqlite")) as {
        Database: new (path: string, options?: { readonly?: boolean }) => DriverLike
      }
      return new mod.Database(dbPath, readOnly ? { readonly: true } : undefined)
    } catch {
      throw new Error(
        `no built-in SQLite driver available (node:sqlite failed: ${nodeError instanceof Error ? nodeError.message : String(nodeError)})`,
      )
    }
  }
}

export interface AuditStoreOptions {
  integrityCheckOnOpen?: boolean
  readOnly?: boolean
}

export class AuditStore {
  private readonly db: DriverLike
  private readonly dbPath: string
  private readonly statements = new Map<string, StatementLike>()
  private txDepth = 0
  private closed = false
  private readonly journalMode: string
  readonly readOnly: boolean

  private constructor(db: DriverLike, dbPath: string, options: AuditStoreOptions = {}) {
    this.db = db
    this.dbPath = dbPath
    this.readOnly = options.readOnly === true
    for (const pragma of CONNECTION_PRAGMAS) {
      try {
        this.db.exec(pragma)
      } catch {
        /* non-fatal */
      }
    }
    let mode = "unknown"
    try {
      this.db.exec("PRAGMA journal_mode = WAL")
      const row = this.db.prepare("PRAGMA journal_mode").get() as { journal_mode?: string } | undefined
      mode = String(row?.journal_mode ?? "unknown")
    } catch {
      /* runtime default */
    }
    this.journalMode = mode
    if (!this.readOnly) {
      this.applyMigrations()
      this.restrictFilePermissions()
      if (options.integrityCheckOnOpen !== false) this.verifyOnOpen()
    }
  }

  static async open(dbPath: string, options: AuditStoreOptions = {}): Promise<AuditStore> {
    if (!options.readOnly && !isMemoryPath(dbPath)) mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 })
    if (options.readOnly && !isMemoryPath(dbPath) && !existsSync(dbPath))
      throw new Error(`audit database not found: ${dbPath}`)
    let db: DriverLike
    try {
      db = await openDriver(dbPath, options.readOnly === true)
    } catch (error) {
      throw new Error(
        `Failed to open audit database at ${dbPath}: ${error instanceof Error ? error.message : String(error)}`,
      )
    }
    try {
      return new AuditStore(db, dbPath, options)
    } catch (error) {
      try {
        db.close()
      } catch {
        /* preserve original */
      }
      throw error
    }
  }

  get journalModeInUse(): string {
    return this.journalMode
  }

  get path(): string {
    return this.dbPath
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    this.statements.clear()
    try {
      this.db.close()
    } catch {
      /* already closed */
    }
  }

  private prepare(sql: string): StatementLike {
    let stmt = this.statements.get(sql)
    if (!stmt) {
      stmt = this.db.prepare(sql)
      this.statements.set(sql, stmt)
    }
    return stmt
  }

  get schemaVersion(): number {
    const row = this.db.prepare("PRAGMA user_version").get() as { user_version?: number } | undefined
    return Number(row?.user_version ?? 0)
  }

  /** Stage 7: consistent pre-migration backup (VACUUM INTO cannot run inside the migration transaction). A failure aborts migration fail-closed. */
  private backupBeforeMigration(): void {
    if (isMemoryPath(this.dbPath) || !existsSync(this.dbPath)) return
    const current = this.schemaVersion
    if (current <= 0 || current >= LATEST_SCHEMA_VERSION) return
    const dir = join(dirname(this.dbPath), "backups")
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    const stamp = new Date().toISOString().replace(/[:.]/g, "-")
    const target = join(dir, `${basename(this.dbPath)}.v${current}.${stamp}.bak`)
    this.db.exec(`VACUUM INTO '${target.replaceAll("'", "''")}'`)
  }
  private applyMigrations(): void {
    this.backupBeforeMigration()
    this.transaction(() => {
      let current = this.schemaVersion
      for (const migration of MIGRATIONS) {
        if (migration.version <= current) continue
        for (const statement of migration.statements) this.db.exec(statement)
        this.db.exec(`PRAGMA user_version = ${migration.version}`)
        current = migration.version
      }
      if (current !== LATEST_SCHEMA_VERSION) {
        throw new Error(
          `Audit database schema is v${current} but this build expects v${LATEST_SCHEMA_VERSION}. Refusing to run with an incompatible database: ${this.dbPath}`,
        )
      }
    })
  }

  integrityCheck(): string {
    const row = this.db.prepare("PRAGMA integrity_check").get() as { integrity_check?: string } | undefined
    return String(row?.integrity_check ?? "unknown")
  }

  private verifyOnOpen(): void {
    try {
      if (!isMemoryPath(this.dbPath) && existsSync(this.dbPath) && statSync(this.dbPath).size > INTEGRITY_CHECK_MAX_BYTES)
        return
      const result = this.integrityCheck()
      if (result !== "ok") console.error(`[cccode-audit] integrity_check reported: ${result}`)
    } catch {
      /* never prevent startup */
    }
  }

  private restrictFilePermissions(): void {
    if (isMemoryPath(this.dbPath) || process.platform === "win32") return
    for (const suffix of ["", "-wal", "-shm"]) {
      const target = this.dbPath + suffix
      try {
        if (existsSync(target)) chmodSync(target, 0o600)
      } catch {
        /* best effort */
      }
    }
  }

  private beginImmediate(): void {
    let lastError: unknown
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        this.db.exec("BEGIN IMMEDIATE")
        return
      } catch (error) {
        lastError = error
        if (!isBusy(error)) throw error
        sleepSync(25 * (attempt + 1))
      }
    }
    throw lastError
  }

  transaction<T>(fn: () => T): T {
    if (this.txDepth > 0) {
      const name = `cc_sp_${this.txDepth}`
      this.db.exec(`SAVEPOINT ${name}`)
      this.txDepth++
      try {
        const result = fn()
        this.db.exec(`RELEASE ${name}`)
        return result
      } catch (error) {
        try {
          this.db.exec(`ROLLBACK TO ${name}`)
          this.db.exec(`RELEASE ${name}`)
        } catch {
          /* preserve original */
        }
        throw error
      } finally {
        this.txDepth--
      }
    }
    this.beginImmediate()
    this.txDepth = 1
    try {
      const result = fn()
      this.db.exec("COMMIT")
      return result
    } catch (error) {
      try {
        this.db.exec("ROLLBACK")
      } catch {
        /* preserve original */
      }
      throw error
    } finally {
      this.txDepth = 0
    }
  }

  // -------------------------------------------------------------------- append

  private rowToRecord(row: Record<string, unknown>): AuditRecord {
    const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v))
    return {
      seq: Number(row.seq),
      id: String(row.id),
      timestamp: String(row.timestamp),
      category: String(row.category) as AuditRecord["category"],
      action: String(row.action),
      actor: String(row.actor),
      actorRole: str(row.actor_role),
      sessionID: str(row.session_id),
      teamID: str(row.team_id),
      target: str(row.target),
      permission: str(row.permission),
      decision: String(row.decision) as AuditRecord["decision"],
      result: str(row.result),
      reason: str(row.reason),
      relatedID: str(row.related_id),
      prevHash: String(row.prev_hash),
      hash: String(row.hash),
    }
  }

  private recordSelect = `SELECT seq, id, timestamp, category, action, actor, actor_role, session_id, team_id,
      target, permission, decision, result, reason, related_id, prev_hash, hash FROM audit_records`

  /**
   * Append one record. The record must already be redacted/clamped by the
   * service layer; this method only chains and stores it. The chain head
   * is read inside the same IMMEDIATE transaction as the insert.
   */
  append(input: Omit<AuditRecord, "seq" | "prevHash" | "hash">): AuditRecord {
    if (this.readOnly) throw new Error("audit store is read-only")
    return this.transaction(() => {
      const head = this.prepare("SELECT hash FROM audit_records ORDER BY seq DESC LIMIT 1").get() as
        | { hash: string }
        | undefined
      const prevHash = head?.hash ?? GENESIS
      const hash = recordHash(input, prevHash)
      this.prepare(
        `INSERT INTO audit_records (id, timestamp, category, action, actor, actor_role, session_id, team_id,
           target, permission, decision, result, reason, related_id, prev_hash, hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        nz(input.id), nz(input.timestamp), nz(input.category), nz(input.action), nz(input.actor),
        nz(input.actorRole), nz(input.sessionID), nz(input.teamID), nz(input.target), nz(input.permission),
        nz(input.decision), nz(input.result), nz(input.reason), nz(input.relatedID), nz(prevHash), nz(hash),
      )
      const seqRow = this.prepare("SELECT last_insert_rowid() AS seq").get() as { seq: number } | undefined
      const seq = Number(seqRow?.seq ?? 0)
      const stored = seq > 0 ? this.getBySeq(seq) : null
      if (!stored) throw new Error("audit record was not stored")
      return stored
    })
  }

  getBySeq(seq: number): AuditRecord | null {
    const row = this.prepare(`${this.recordSelect} WHERE seq = ?`).get(nz(seq)) as Record<string, unknown> | undefined
    return row ? this.rowToRecord(row) : null
  }

  getByID(id: string): AuditRecord | null {
    const row = this.prepare(`${this.recordSelect} WHERE id = ?`).get(nz(id)) as Record<string, unknown> | undefined
    return row ? this.rowToRecord(row) : null
  }

  query(query: AuditQuery = {}): AuditRecord[] {
    const clauses: string[] = []
    const params: unknown[] = []
    const add = (column: string, value: string | undefined) => {
      if (value !== undefined) {
        clauses.push(`${column} = ?`)
        params.push(value)
      }
    }
    add("category", query.category)
    add("action", query.action)
    add("actor", query.actor)
    add("session_id", query.sessionID)
    add("team_id", query.teamID)
    if (query.since !== undefined) {
      clauses.push("timestamp >= ?")
      params.push(query.since)
    }
    if (query.until !== undefined) {
      clauses.push("timestamp <= ?")
      params.push(query.until)
    }
    const limit = query.limit === undefined ? 100 : Math.min(10_000, Math.max(1, Math.trunc(query.limit)))
    params.push(nz(limit))
    const sql = `${this.recordSelect}${clauses.length ? ` WHERE ${clauses.join(" AND ")}` : ""} ORDER BY seq DESC LIMIT ?`
    return (this.prepare(sql).all(...params) as Record<string, unknown>[]).map((r) => this.rowToRecord(r))
  }

  count(): number {
    const row = this.prepare("SELECT COUNT(*) AS c FROM audit_records").get() as { c: number } | undefined
    return Number(row?.c ?? 0)
  }

  headHash(): string {
    const row = this.prepare("SELECT hash FROM audit_records ORDER BY seq DESC LIMIT 1").get() as
      | { hash: string }
      | undefined
    return row?.hash ?? GENESIS
  }

  /** Recompute the whole chain from genesis and compare every link. */
  verifyChain(): ChainVerification {
    const rows = this.prepare(`${this.recordSelect} ORDER BY seq ASC`).all() as Record<string, unknown>[]
    let prev = GENESIS
    let checked = 0
    for (const row of rows) {
      const record = this.rowToRecord(row)
      checked++
      if (record.prevHash !== prev)
        return { ok: false, checked, firstBadSeq: record.seq, reason: `prev_hash mismatch at seq ${record.seq}` }
      const expected = recordHash(record, prev)
      if (expected !== record.hash)
        return { ok: false, checked, firstBadSeq: record.seq, reason: `hash mismatch at seq ${record.seq}` }
      prev = record.hash
    }
    return { ok: true, checked }
  }

  diagnostics() {
    return {
      databasePath: this.dbPath,
      schemaVersion: this.schemaVersion,
      journalMode: this.journalMode,
      integrity: this.integrityCheck(),
      records: this.count(),
      headHash: this.headHash(),
    }
  }
}

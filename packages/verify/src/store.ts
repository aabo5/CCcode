/**
 * SQLite-backed verification storage in a separate `verify.db`.
 * Same conventions as checkpoint.db/team.db (Stage 3/4): built-in driver
 * (`node:sqlite` → `bun:sqlite` fallback), WAL, busy_timeout,
 * `BEGIN IMMEDIATE` transactions with savepoints, forward-only migrations,
 * integrity checks, owner-only permissions, parameterized SQL (≤3.39.4).
 */
import { chmodSync, existsSync, mkdirSync, statSync } from "node:fs"
import { basename, dirname, join } from "node:path"
import { CONNECTION_PRAGMAS, LATEST_SCHEMA_VERSION, MIGRATIONS } from "./schema.js"
import type { Evidence, Requirement, Subject } from "./types.js"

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

function nz(value: unknown): string | number | bigint | null {
  if (value === undefined || value === null) return null
  if (typeof value === "boolean") return value ? 1 : 0
  if (typeof value === "string" || typeof value === "number" || typeof value === "bigint") return value
  return String(value)
}

function requireId(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(`${label} must be a non-empty string`)
  return value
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

function parseList(value: unknown): string[] {
  try {
    const parsed = JSON.parse(String(value ?? "[]"))
    return Array.isArray(parsed) ? parsed.map((item) => String(item)) : []
  } catch {
    return []
  }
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

export interface VerifyStoreOptions {
  integrityCheckOnOpen?: boolean
  readOnly?: boolean
}

export class VerifyStore {
  private readonly db: DriverLike
  private readonly dbPath: string
  private readonly statements = new Map<string, StatementLike>()
  private txDepth = 0
  private closed = false
  private readonly journalMode: string
  readonly readOnly: boolean

  private constructor(db: DriverLike, dbPath: string, options: VerifyStoreOptions = {}) {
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

  static async open(dbPath: string, options: VerifyStoreOptions = {}): Promise<VerifyStore> {
    if (!options.readOnly && !isMemoryPath(dbPath)) mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 })
    if (options.readOnly && !isMemoryPath(dbPath) && !existsSync(dbPath))
      throw new Error(`verification database not found: ${dbPath}`)
    let db: DriverLike
    try {
      db = await openDriver(dbPath, options.readOnly === true)
    } catch (error) {
      throw new Error(
        `Failed to open verification database at ${dbPath}: ${error instanceof Error ? error.message : String(error)}`,
      )
    }
    try {
      return new VerifyStore(db, dbPath, options)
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
          `Verification database schema is v${current} but this build expects v${LATEST_SCHEMA_VERSION}. Refusing to run with an incompatible database: ${this.dbPath}`,
        )
      }
    })
  }

  integrityCheck(): string {
    const row = this.db.prepare("PRAGMA integrity_check").get() as { integrity_check?: string } | undefined
    return String(row?.integrity_check ?? "unknown")
  }

  foreignKeyCheck(): number {
    return (this.db.prepare("PRAGMA foreign_key_check").all() as unknown[]).length
  }

  private verifyOnOpen(): void {
    try {
      if (!isMemoryPath(this.dbPath) && existsSync(this.dbPath) && statSync(this.dbPath).size > INTEGRITY_CHECK_MAX_BYTES)
        return
      const result = this.integrityCheck()
      if (result !== "ok") console.error(`[cccode-verify] integrity_check reported: ${result}`)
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

  // ------------------------------------------------------------------ subjects

  insertSubject(subject: Subject): void {
    this.prepare(
      `INSERT INTO subjects (id, kind, ref_id, team_id, title, objective, fingerprint, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      nz(subject.id), nz(subject.kind), nz(subject.refID), nz(subject.teamID ?? null), nz(subject.title),
      nz(subject.objective), nz(subject.fingerprint ?? null), nz(subject.createdAt), nz(subject.updatedAt),
    )
  }

  private rowToSubject(row: Record<string, unknown>): Subject {
    const str = (v: unknown): string | undefined => (v === null || v === undefined ? undefined : String(v))
    return {
      id: String(row.id),
      kind: String(row.kind) as Subject["kind"],
      refID: String(row.ref_id),
      teamID: str(row.team_id),
      title: String(row.title ?? ""),
      objective: String(row.objective ?? ""),
      fingerprint: str(row.fingerprint),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }
  }

  private subjectSelect = `SELECT id, kind, ref_id, team_id, title, objective, fingerprint, created_at, updated_at FROM subjects`

  getSubject(id: string): Subject | null {
    const row = this.prepare(`${this.subjectSelect} WHERE id = ?`).get(requireId(id, "subjectID")) as
      | Record<string, unknown>
      | undefined
    return row ? this.rowToSubject(row) : null
  }

  getSubjectByRef(kind: string, refID: string): Subject | null {
    const row = this.prepare(`${this.subjectSelect} WHERE kind = ? AND ref_id = ? ORDER BY created_at DESC LIMIT 1`).get(
      nz(kind),
      nz(refID),
    ) as Record<string, unknown> | undefined
    return row ? this.rowToSubject(row) : null
  }

  listSubjects(): Subject[] {
    return (this.prepare(`${this.subjectSelect} ORDER BY created_at`).all() as Record<string, unknown>[]).map((r) =>
      this.rowToSubject(r),
    )
  }

  updateSubjectFingerprint(id: string, fingerprint: string): void {
    this.prepare("UPDATE subjects SET fingerprint = ?, updated_at = ? WHERE id = ?").run(nz(fingerprint), nz(nowIso()), nz(id))
  }

  // -------------------------------------------------------------- requirements

  insertRequirement(requirement: Requirement): void {
    this.prepare(
      `INSERT INTO requirements (id, subject_id, description, category, method, mandatory, source, files,
         depends_on, status, fail_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      nz(requirement.id), nz(requirement.subjectID), nz(requirement.description), nz(requirement.category),
      nz(requirement.method), nz(requirement.mandatory ? 1 : 0), nz(requirement.source),
      nz(JSON.stringify(requirement.files)), nz(JSON.stringify(requirement.dependsOn)), nz(requirement.status),
      nz(requirement.failCount), nz(requirement.createdAt), nz(requirement.updatedAt),
    )
  }

  private rowToRequirement(row: Record<string, unknown>): Requirement {
    return {
      id: String(row.id),
      subjectID: String(row.subject_id),
      description: String(row.description),
      category: String(row.category) as Requirement["category"],
      method: String(row.method) as Requirement["method"],
      mandatory: Number(row.mandatory ?? 1) === 1,
      source: String(row.source ?? "explicit") as Requirement["source"],
      files: parseList(row.files),
      dependsOn: parseList(row.depends_on),
      status: String(row.status) as Requirement["status"],
      failCount: Number(row.fail_count ?? 0),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }
  }

  private requirementSelect = `SELECT id, subject_id, description, category, method, mandatory, source, files,
      depends_on, status, fail_count, created_at, updated_at FROM requirements`

  getRequirement(id: string): Requirement | null {
    const row = this.prepare(`${this.requirementSelect} WHERE id = ?`).get(requireId(id, "requirementID")) as
      | Record<string, unknown>
      | undefined
    return row ? this.rowToRequirement(row) : null
  }

  listRequirements(subjectID: string): Requirement[] {
    const rows = this.prepare(`${this.requirementSelect} WHERE subject_id = ? ORDER BY created_at, id`).all(
      requireId(subjectID, "subjectID"),
    ) as Record<string, unknown>[]
    return rows.map((r) => this.rowToRequirement(r))
  }

  updateRequirement(
    id: string,
    patch: Partial<Pick<Requirement, "status" | "failCount" | "files" | "dependsOn" | "description">>,
  ): Requirement | null {
    const at = nowIso()
    return this.transaction(() => {
      const current = this.getRequirement(id)
      if (!current) return null
      const next: Requirement = { ...current, ...patch, updatedAt: at }
      this.prepare(
        `UPDATE requirements SET description = ?, files = ?, depends_on = ?, status = ?, fail_count = ?, updated_at = ? WHERE id = ?`,
      ).run(
        nz(next.description), nz(JSON.stringify(next.files)), nz(JSON.stringify(next.dependsOn)),
        nz(next.status), nz(next.failCount), nz(at), nz(id),
      )
      return this.getRequirement(id)
    })
  }

  countRequirements(subjectID: string): number {
    const row = this.prepare("SELECT COUNT(*) AS c FROM requirements WHERE subject_id = ?").get(
      requireId(subjectID, "subjectID"),
    ) as { c: number } | undefined
    return Number(row?.c ?? 0)
  }

  // ------------------------------------------------------------------ evidence

  insertEvidence(evidence: Evidence): void {
    this.prepare(
      `INSERT INTO evidence (id, subject_id, requirement_id, method, operation, result, exit_code,
         output_summary, output_hash, session_id, job_id, fingerprint, files, stale, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      nz(evidence.id), nz(evidence.subjectID), nz(evidence.requirementID), nz(evidence.method),
      nz(evidence.operation), nz(evidence.result), nz(evidence.exitCode ?? null), nz(evidence.outputSummary),
      nz(evidence.outputHash), nz(evidence.sessionID ?? null), nz(evidence.jobID ?? null),
      nz(evidence.fingerprint ?? null), nz(JSON.stringify(evidence.files)), nz(evidence.stale ? 1 : 0),
      nz(evidence.createdAt),
    )
  }

  private rowToEvidence(row: Record<string, unknown>): Evidence {
    const str = (v: unknown): string | undefined => (v === null || v === undefined ? undefined : String(v))
    return {
      id: String(row.id),
      subjectID: String(row.subject_id),
      requirementID: String(row.requirement_id),
      method: String(row.method) as Evidence["method"],
      operation: String(row.operation ?? ""),
      result: String(row.result) as Evidence["result"],
      exitCode: row.exit_code === null || row.exit_code === undefined ? undefined : Number(row.exit_code),
      outputSummary: String(row.output_summary ?? ""),
      outputHash: String(row.output_hash ?? ""),
      sessionID: str(row.session_id),
      jobID: str(row.job_id),
      fingerprint: str(row.fingerprint),
      files: parseList(row.files),
      stale: Number(row.stale ?? 0) === 1,
      createdAt: String(row.created_at),
    }
  }

  private evidenceSelect = `SELECT id, subject_id, requirement_id, method, operation, result, exit_code,
      output_summary, output_hash, session_id, job_id, fingerprint, files, stale, created_at FROM evidence`

  listEvidence(requirementID: string): Evidence[] {
    const rows = this.prepare(`${this.evidenceSelect} WHERE requirement_id = ? ORDER BY created_at, id`).all(
      requireId(requirementID, "requirementID"),
    ) as Record<string, unknown>[]
    return rows.map((r) => this.rowToEvidence(r))
  }

  listSubjectEvidence(subjectID: string): Evidence[] {
    const rows = this.prepare(`${this.evidenceSelect} WHERE subject_id = ? ORDER BY created_at, id`).all(
      requireId(subjectID, "subjectID"),
    ) as Record<string, unknown>[]
    return rows.map((r) => this.rowToEvidence(r))
  }

  markEvidenceStale(ids: readonly string[]): void {
    if (ids.length === 0) return
    this.transaction(() => {
      const stmt = this.prepare("UPDATE evidence SET stale = 1 WHERE id = ?")
      for (const id of ids) stmt.run(nz(id))
    })
  }

  // --------------------------------------------------------------------- events

  insertEvent(subjectID: string, kind: string, actor: string, detail = ""): void {
    this.prepare("INSERT INTO verify_events (subject_id, kind, actor, detail, created_at) VALUES (?, ?, ?, ?, ?)").run(
      nz(subjectID), nz(kind), nz(actor), nz(detail), nz(nowIso()),
    )
  }

  /** Retention (Stage 6): stale evidence older than cutoff. Fresh evidence is never a candidate. */
  listPurgeCandidates(cutoffISO: string): Array<{ id: string; subjectID: string; createdAt: string }> {
    const rows = this.prepare(
      "SELECT id, subject_id, created_at FROM evidence WHERE stale = 1 AND created_at < ? ORDER BY created_at",
    ).all(nz(cutoffISO)) as Array<{ id: string; subject_id: string; created_at: string }>
    return rows.map((r) => ({ id: r.id, subjectID: r.subject_id, createdAt: r.created_at }))
  }

  purgeEvidence(ids: readonly string[]): number {
    return this.transaction(() => {
      let removed = 0
      const stmt = this.prepare("DELETE FROM evidence WHERE id = ? AND stale = 1")
      for (const id of ids) removed += Number(stmt.run(nz(id)).changes ?? 0)
      return removed
    })
  }

  diagnostics() {
    return {
      databasePath: this.dbPath,
      schemaVersion: this.schemaVersion,
      journalMode: this.journalMode,
      integrity: this.integrityCheck(),
      foreignKeyViolations: this.foreignKeyCheck(),
    }
  }
}

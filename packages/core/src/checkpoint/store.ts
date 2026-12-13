export * as CheckpointStoreModule from "./store.js"

/**
 * SQLite-backed checkpoint storage (separate `checkpoint.db`, never the
 * core OpenCode database).
 *
 * Ported from checkpoint-orchestrator (MIT, Copyright 2026 Evan) and
 * extended with the tool-execution journal and persisted resume plans.
 *
 * Design notes:
 *  - The driver is the platform's built-in SQLite: `node:sqlite`
 *    (DatabaseSync) where available, falling back to `bun:sqlite`. Both
 *    ship with the runtimes OpenCode already requires, so there is no
 *    native build step. On runtimes without either (workerd), opening
 *    fails and the checkpoint plugin stays inert instead of crashing.
 *  - Every read/write is scoped by `session_id`, which makes session
 *    isolation an invariant of the storage layer rather than of callers.
 *  - Writes that must not interleave (checkpoint + snapshot + prune,
 *    counter ticks, journal transitions) run inside a single transaction;
 *    the helper is re-entrant via savepoints. `BEGIN IMMEDIATE` plus
 *    `busy_timeout` makes concurrent processes wait instead of corrupting.
 *  - SQL stays within SQLite 3.39.4.
 */
import { chmodSync, existsSync, mkdirSync, statSync } from "node:fs"
import { basename, dirname, join } from "node:path"
import { CONNECTION_PRAGMAS, LATEST_SCHEMA_VERSION, MIGRATIONS } from "./schema.js"
import {
  emptyRuntime,
  type CheckpointData,
  type ExecutionState,
  type ResumePlan,
  type SessionRef,
  type SessionRuntime,
  type SnapshotKind,
  type SnapshotRecord,
  type StoredCheckpoint,
  type ToolExecution,
} from "./types.js"
import { normalizeData, nowIso } from "./util.js"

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

export interface StoreOptions {
  /** Maximum snapshots retained per session (default 10). */
  historyLimit?: number
  /** Run `PRAGMA integrity_check` on open for small databases. Default true. */
  integrityCheckOnOpen?: boolean
}

export interface AddSnapshotInput {
  sessionID: string
  projectID: string
  name: string
  kind: SnapshotKind
  data: CheckpointData
  savedAt?: string
}

export interface SaveCheckpointInput {
  sessionID: string
  projectID: string
  data: CheckpointData
  synthesized?: boolean
}

export interface ClearResult {
  checkpoints: number
  snapshots: number
  runtime: number
  executions: number
  plans: number
}

export interface StartExecutionInput {
  id: string
  sessionID: string
  projectID: string
  tool: string
  agent?: string
  messageID?: string
  sideEffect: ToolExecution["sideEffect"]
  idempotencyKey?: string
  idempotentVerified: boolean
  compensation?: string
  inputSummary?: string
  inputHash?: string
}

const DEFAULT_HISTORY_LIMIT = 10
const INTEGRITY_CHECK_MAX_BYTES = 64 * 1024 * 1024

/** Drivers only bind null/number/bigint/string/typed arrays. */
function nz(value: unknown): string | number | bigint | null {
  if (value === undefined || value === null) return null
  if (typeof value === "boolean") return value ? 1 : 0
  if (typeof value === "string" || typeof value === "number" || typeof value === "bigint") return value
  return String(value)
}

function requireId(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`${label} must be a non-empty string`)
  }
  return value
}

function sleepSync(ms: number): void {
  try {
    const sab = new SharedArrayBuffer(4)
    Atomics.wait(new Int32Array(sab), 0, 0, ms)
  } catch {
    /* Atomics unavailable in this context: fall through, busy_timeout still applies. */
  }
}

function isBusy(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /SQLITE_BUSY|database is locked|database table is locked/i.test(message)
}

function isMemoryPath(dbPath: string): boolean {
  return dbPath === ":memory:" || dbPath.startsWith("file::memory:")
}

async function openDriver(dbPath: string): Promise<DriverLike> {
  try {
    const mod = (await import("node:sqlite")) as { DatabaseSync: new (path: string) => DriverLike }
    return new mod.DatabaseSync(dbPath)
  } catch (nodeError) {
    try {
      const mod = (await import("bun:sqlite")) as { Database: new (path: string) => DriverLike }
      return new mod.Database(dbPath)
    } catch {
      throw new Error(
        `no built-in SQLite driver available (node:sqlite failed: ${nodeError instanceof Error ? nodeError.message : String(nodeError)})`,
      )
    }
  }
}

export class CheckpointStore {
  private readonly db: DriverLike
  private readonly dbPath: string
  private readonly statements = new Map<string, StatementLike>()
  private readonly historyLimit: number
  private txDepth = 0
  private closed = false
  private readonly journalMode: string

  private constructor(db: DriverLike, dbPath: string, options: StoreOptions = {}) {
    this.db = db
    this.dbPath = dbPath
    this.historyLimit = Math.max(1, Math.trunc(options.historyLimit ?? DEFAULT_HISTORY_LIMIT))

    for (const pragma of CONNECTION_PRAGMAS) {
      try {
        this.db.exec(pragma)
      } catch {
        /* pragma unsupported in this runtime: non-fatal */
      }
    }

    let mode = "unknown"
    try {
      this.db.exec("PRAGMA journal_mode = WAL")
      const row = this.db.prepare("PRAGMA journal_mode").get() as { journal_mode?: string } | undefined
      mode = String(row?.journal_mode ?? "unknown")
    } catch {
      /* falls back to the runtime default (delete/truncate) */
    }
    this.journalMode = mode

    this.applyMigrations()
    this.restrictFilePermissions()

    if (options.integrityCheckOnOpen !== false) this.verifyOnOpen()
  }

  static async open(dbPath: string, options: StoreOptions = {}): Promise<CheckpointStore> {
    if (!isMemoryPath(dbPath)) mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 })
    let db: DriverLike
    try {
      db = await openDriver(dbPath)
    } catch (error) {
      throw new Error(
        `Failed to open checkpoint database at ${dbPath}: ${error instanceof Error ? error.message : String(error)}`,
      )
    }
    try {
      return new CheckpointStore(db, dbPath, options)
    } catch (error) {
      try {
        db.close()
      } catch {
        /* preserve the original error */
      }
      throw error
    }
  }

  // ---------------------------------------------------------------- lifecycle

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
      /* already closed by the runtime */
    }
  }

  // ---------------------------------------------------------------- migrations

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
    // The entire upgrade runs inside one BEGIN IMMEDIATE transaction that
    // re-reads `user_version` after acquiring the write lock. Two processes
    // opening a brand-new database at the same instant both observe version 0
    // before either commits; without the in-transaction re-read the loser
    // replays `CREATE TABLE` and dies. One transaction also means a
    // multi-step upgrade is all-or-nothing: an interrupted migration leaves
    // the previous version intact for the next open to finish.
    // Stage 7: a consistent VACUUM INTO backup of the pre-migration file is
    // taken first (outside the transaction — VACUUM cannot run inside one);
    // a backup failure aborts migration instead of proceeding unprotected.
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
          `Checkpoint database schema is v${current} but this build expects v${LATEST_SCHEMA_VERSION}. ` +
            `Refusing to run with an incompatible database: ${this.dbPath}`,
        )
      }
    })
  }

  // ---------------------------------------------------------------- integrity

  private verifyOnOpen(): void {
    try {
      if (!isMemoryPath(this.dbPath)) {
        if (!existsSync(this.dbPath)) return
        if (statSync(this.dbPath).size > INTEGRITY_CHECK_MAX_BYTES) return
      }
      const result = this.integrityCheck()
      if (result !== "ok") {
        console.error(`[cccode-checkpoint] integrity_check reported: ${result}`)
      }
    } catch {
      /* verification must never prevent startup */
    }
  }

  integrityCheck(): string {
    const row = this.db.prepare("PRAGMA integrity_check").get() as { integrity_check?: string } | undefined
    return String(row?.integrity_check ?? "unknown")
  }

  foreignKeyCheck(): number {
    const rows = this.db.prepare("PRAGMA foreign_key_check").all() as unknown[]
    return rows.length
  }

  private restrictFilePermissions(): void {
    if (isMemoryPath(this.dbPath) || process.platform === "win32") return
    for (const suffix of ["", "-wal", "-shm"]) {
      const target = this.dbPath + suffix
      try {
        if (existsSync(target)) chmodSync(target, 0o600)
      } catch {
        /* best effort: permissions may be managed by the platform */
      }
    }
  }

  // --------------------------------------------------------------- transactions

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

  /** Run `fn` atomically. Nested calls use savepoints. */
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
          /* preserve the original error */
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
        /* preserve the original error */
      }
      throw error
    } finally {
      this.txDepth = 0
    }
  }

  // ---------------------------------------------------------- projects/sessions

  ensureProject(projectID: string, directory: string, canonical?: string): void {
    const at = nowIso()
    this.prepare(
      `INSERT INTO projects (id, directory, canonical, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         directory = excluded.directory,
         canonical = COALESCE(excluded.canonical, projects.canonical),
         updated_at = excluded.updated_at`,
    ).run(nz(projectID), nz(directory), nz(canonical), nz(at), nz(at))
  }

  ensureSession(ref: SessionRef): void {
    this.ensureProject(ref.projectID, ref.projectDirectory)
    this.upsertSession(ref)
  }

  private ensureProjectPlaceholder(projectID: string): void {
    const at = nowIso()
    this.prepare(
      `INSERT INTO projects (id, directory, canonical, created_at, updated_at)
       VALUES (?, ?, NULL, ?, ?)
       ON CONFLICT(id) DO UPDATE SET updated_at = excluded.updated_at`,
    ).run(nz(projectID), nz(projectID), nz(at), nz(at))
  }

  private upsertSession(ref: SessionRef): void {
    const at = nowIso()
    this.prepare(
      `INSERT INTO sessions (id, project_id, parent_id, title, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         project_id = excluded.project_id,
         parent_id = COALESCE(excluded.parent_id, sessions.parent_id),
         title = COALESCE(excluded.title, sessions.title),
         updated_at = excluded.updated_at`,
    ).run(
      nz(ref.sessionID),
      nz(ref.projectID),
      nz(ref.parentID ?? null),
      nz(ref.title ?? null),
      nz(at),
      nz(at),
    )
  }

  getSession(sessionID: string): { id: string; projectID: string; parentID: string | null; title: string | null } | null {
    const row = this.prepare("SELECT id, project_id, parent_id, title FROM sessions WHERE id = ?").get(
      requireId(sessionID, "sessionID"),
    ) as { id: string; project_id: string; parent_id: string | null; title: string | null } | undefined
    if (!row) return null
    return { id: row.id, projectID: row.project_id, parentID: row.parent_id, title: row.title }
  }

  listSessionIds(): string[] {
    const rows = this.prepare("SELECT id FROM sessions ORDER BY created_at").all() as { id: string }[]
    return rows.map((row) => row.id)
  }

  // ---------------------------------------------------------------- checkpoints

  private rowToData(row: Record<string, unknown>): CheckpointData {
    const parseArray = (value: unknown): string[] => {
      try {
        const parsed = JSON.parse(String(value ?? "[]"))
        return Array.isArray(parsed) ? parsed.map((item) => String(item)) : []
      } catch {
        return []
      }
    }
    return {
      version: Number(row.schema_version ?? 0),
      updatedAt: String(row.updated_at ?? ""),
      task: {
        title: row.title === null || row.title === undefined ? undefined : String(row.title),
        objective: row.objective === null || row.objective === undefined ? undefined : String(row.objective),
        status: (row.status ?? undefined) as CheckpointData["task"] extends { status?: infer S } ? S : never,
      },
      summary: row.summary === null || row.summary === undefined ? undefined : String(row.summary),
      currentPlan: parseArray(row.current_plan),
      completedSteps: parseArray(row.completed_steps),
      nextSteps: parseArray(row.next_steps),
      blockers: parseArray(row.blockers),
      filesTouched: parseArray(row.files_touched),
      notes: parseArray(row.notes),
    }
  }

  loadCheckpoint(sessionID: string): StoredCheckpoint | null {
    const row = this.prepare(
      `SELECT title, objective, status, summary, current_plan, completed_steps, next_steps,
              blockers, files_touched, notes, schema_version, synthesized, created_at, updated_at
       FROM checkpoints WHERE session_id = ?`,
    ).get(requireId(sessionID, "sessionID")) as Record<string, unknown> | undefined
    if (!row) return null
    return {
      data: this.rowToData(row),
      synthesized: Number(row.synthesized ?? 0) === 1,
      createdAt: String(row.created_at ?? ""),
      updatedAt: String(row.updated_at ?? ""),
    }
  }

  /** Insert or update the session's single live checkpoint. */
  saveCheckpoint(input: SaveCheckpointInput): void {
    const { data } = input
    const now = data.updatedAt || nowIso()
    this.ensureSessionIfMissing(input.sessionID, input.projectID)
    this.prepare(
      `INSERT INTO checkpoints (
         session_id, project_id, title, objective, status, summary, current_plan, completed_steps,
         next_steps, blockers, files_touched, notes, schema_version, synthesized, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(session_id) DO UPDATE SET
         title = excluded.title,
         objective = excluded.objective,
         status = excluded.status,
         summary = excluded.summary,
         current_plan = excluded.current_plan,
         completed_steps = excluded.completed_steps,
         next_steps = excluded.next_steps,
         blockers = excluded.blockers,
         files_touched = excluded.files_touched,
         notes = excluded.notes,
         schema_version = excluded.schema_version,
         synthesized = excluded.synthesized,
         updated_at = excluded.updated_at`,
    ).run(
      requireId(input.sessionID, "sessionID"),
      requireId(input.projectID, "projectID"),
      nz(data.task?.title ?? null),
      nz(data.task?.objective ?? null),
      nz(data.task?.status ?? null),
      nz(data.summary ?? null),
      nz(JSON.stringify(data.currentPlan ?? [])),
      nz(JSON.stringify(data.completedSteps ?? [])),
      nz(JSON.stringify(data.nextSteps ?? [])),
      nz(JSON.stringify(data.blockers ?? [])),
      nz(JSON.stringify(data.filesTouched ?? [])),
      nz(JSON.stringify(data.notes ?? [])),
      nz(data.version),
      nz(input.synthesized ? 1 : 0),
      nz(now),
      nz(now),
    )
  }

  private ensureSessionIfMissing(sessionID: string, projectID: string): void {
    const existing = this.getSession(sessionID)
    if (existing) return
    this.ensureProjectPlaceholder(projectID)
    this.upsertSession({ sessionID, projectID, projectDirectory: projectID })
  }

  clearSession(sessionID: string): ClearResult {
    return this.transaction(() => {
      const id = requireId(sessionID, "sessionID")
      const checkpoints = Number(this.prepare("DELETE FROM checkpoints WHERE session_id = ?").run(id).changes ?? 0)
      const snapshots = Number(this.prepare("DELETE FROM snapshots WHERE session_id = ?").run(id).changes ?? 0)
      const runtime = Number(this.prepare("DELETE FROM session_runtime WHERE session_id = ?").run(id).changes ?? 0)
      const executions = Number(this.prepare("DELETE FROM tool_executions WHERE session_id = ?").run(id).changes ?? 0)
      const plans = Number(this.prepare("DELETE FROM resume_plans WHERE session_id = ?").run(id).changes ?? 0)
      return { checkpoints, snapshots, runtime, executions, plans }
    })
  }

  // ------------------------------------------------------------------ snapshots

  private rowToSnapshot(row: Record<string, unknown>): SnapshotRecord {
    let data: CheckpointData
    try {
      data = normalizeData(JSON.parse(String(row.payload ?? "{}")))
    } catch {
      data = normalizeData({})
    }
    return {
      id: Number(row.id),
      name: String(row.name),
      kind: String(row.kind) as SnapshotKind,
      savedAt: String(row.captured_at),
      schemaVersion: Number(row.schema_version ?? 0),
      restoredAt: row.restored_at === null || row.restored_at === undefined ? null : String(row.restored_at),
      data,
    }
  }

  addSnapshot(input: AddSnapshotInput): number {
    const savedAt = input.savedAt ?? input.data.updatedAt ?? nowIso()
    this.ensureSessionIfMissing(input.sessionID, input.projectID)
    this.prepare(
      `INSERT INTO snapshots (session_id, project_id, name, kind, captured_at, payload, schema_version)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(session_id, name) DO UPDATE SET
         kind = excluded.kind,
         captured_at = excluded.captured_at,
         payload = excluded.payload,
         schema_version = excluded.schema_version,
         restored_at = NULL`,
    ).run(
      requireId(input.sessionID, "sessionID"),
      requireId(input.projectID, "projectID"),
      nz(input.name),
      nz(input.kind),
      nz(savedAt),
      nz(JSON.stringify(input.data)),
      nz(input.data.version),
    )
    const row = this.prepare("SELECT id FROM snapshots WHERE session_id = ? AND name = ?").get(
      requireId(input.sessionID, "sessionID"),
      nz(input.name),
    ) as { id: number } | undefined
    return Number(row?.id ?? 0)
  }

  listSnapshots(sessionID: string, limit?: number): SnapshotRecord[] {
    const limitValue = limit === undefined ? -1 : Math.max(0, Math.trunc(limit))
    const rows = this.prepare(
      `SELECT id, name, kind, captured_at, payload, schema_version, restored_at
       FROM snapshots WHERE session_id = ?
       ORDER BY captured_at DESC, id DESC
       LIMIT ?`,
    ).all(requireId(sessionID, "sessionID"), nz(limitValue)) as Record<string, unknown>[]
    return rows.map((row) => this.rowToSnapshot(row))
  }

  getSnapshot(sessionID: string, name: string): SnapshotRecord | null {
    const row = this.prepare(
      `SELECT id, name, kind, captured_at, payload, schema_version, restored_at
       FROM snapshots WHERE session_id = ? AND name = ?`,
    ).get(requireId(sessionID, "sessionID"), nz(name)) as Record<string, unknown> | undefined
    return row ? this.rowToSnapshot(row) : null
  }

  latestSnapshot(sessionID: string): SnapshotRecord | null {
    const rows = this.listSnapshots(sessionID, 1)
    return rows.length > 0 ? rows[0] : null
  }

  countSnapshots(sessionID: string): number {
    const row = this.prepare("SELECT COUNT(*) AS c FROM snapshots WHERE session_id = ?").get(
      requireId(sessionID, "sessionID"),
    ) as { c: number } | undefined
    return Number(row?.c ?? 0)
  }

  markSnapshotRestored(sessionID: string, name: string, at: string = nowIso()): void {
    this.prepare("UPDATE snapshots SET restored_at = ? WHERE session_id = ? AND name = ?").run(
      nz(at),
      requireId(sessionID, "sessionID"),
      nz(name),
    )
  }

  /**
   * Keep the newest `limit` snapshots, but never remove the most recent
   * pre-restore snapshot: that is the user's undo point.
   */
  pruneSnapshots(sessionID: string, limit: number = this.historyLimit): number {
    const keep = Math.max(1, Math.trunc(limit))
    const result = this.prepare(
      `DELETE FROM snapshots
       WHERE session_id = ?
         AND id NOT IN (
           SELECT id FROM snapshots WHERE session_id = ?
           ORDER BY captured_at DESC, id DESC LIMIT ?
         )
         AND id <> COALESCE((
           SELECT id FROM snapshots WHERE session_id = ? AND kind = 'pre-restore'
           ORDER BY captured_at DESC, id DESC LIMIT 1
         ), -1)`,
    ).run(requireId(sessionID, "sessionID"), requireId(sessionID, "sessionID"), nz(keep), requireId(sessionID, "sessionID"))
    return Number(result.changes ?? 0)
  }

  // ------------------------------------------------------------ runtime counters

  getRuntime(sessionID: string): SessionRuntime {
    const row = this.prepare(
      "SELECT messages_since_save, last_injected_hash, last_autosave_at FROM session_runtime WHERE session_id = ?",
    ).get(requireId(sessionID, "sessionID")) as
      | { messages_since_save: number; last_injected_hash: string; last_autosave_at: string | null }
      | undefined
    if (!row) return emptyRuntime()
    return {
      messagesSinceSave: Number(row.messages_since_save ?? 0),
      lastInjectedHash: String(row.last_injected_hash ?? ""),
      lastAutosaveAt: row.last_autosave_at ?? null,
    }
  }

  setRuntime(sessionID: string, projectID: string, update: Partial<SessionRuntime>): void {
    // Read-modify-write in one transaction: two processes ticking the same
    // session must not lose each other's counter update.
    this.transaction(() => {
      this.ensureSessionIfMissing(sessionID, projectID)
      const current = this.getRuntime(sessionID)
      const next: SessionRuntime = { ...current, ...update }
      this.prepare(
        `INSERT INTO session_runtime (session_id, messages_since_save, last_injected_hash, last_autosave_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(session_id) DO UPDATE SET
           messages_since_save = excluded.messages_since_save,
           last_injected_hash = excluded.last_injected_hash,
           last_autosave_at = excluded.last_autosave_at,
           updated_at = excluded.updated_at`,
      ).run(
        requireId(sessionID, "sessionID"),
        nz(next.messagesSinceSave),
        nz(next.lastInjectedHash),
        nz(next.lastAutosaveAt),
        nz(nowIso()),
      )
    })
  }

  // ------------------------------------------------------- tool-execution journal

  private rowToExecution(row: Record<string, unknown>): ToolExecution {
    const str = (value: unknown): string | undefined =>
      value === null || value === undefined ? undefined : String(value)
    return {
      id: String(row.id),
      sessionID: String(row.session_id),
      projectID: String(row.project_id),
      tool: String(row.tool),
      agent: str(row.agent),
      messageID: str(row.message_id),
      state: String(row.state) as ExecutionState,
      sideEffect: String(row.side_effect) as ToolExecution["sideEffect"],
      idempotencyKey: str(row.idempotency_key),
      idempotentVerified: Number(row.idempotent_verified ?? 0) === 1,
      compensation: str(row.compensation),
      inputSummary: str(row.input_summary),
      inputHash: str(row.input_hash),
      resultSummary: str(row.result_summary),
      resultHash: str(row.result_hash),
      error: str(row.error),
      approvalState: (String(row.approval_state ?? "none") || "none") as ToolExecution["approvalState"],
      startedAt: String(row.started_at),
      updatedAt: String(row.updated_at),
      completedAt: str(row.completed_at),
    }
  }

  private executionSelect = `SELECT id, session_id, project_id, tool, agent, message_id, state, side_effect,
      idempotency_key, idempotent_verified, compensation, input_summary, input_hash, result_summary,
      result_hash, error, approval_state, started_at, updated_at, completed_at
    FROM tool_executions`

  getExecution(id: string): ToolExecution | null {
    const row = this.prepare(`${this.executionSelect} WHERE id = ?`).get(requireId(id, "executionID")) as
      | Record<string, unknown>
      | undefined
    return row ? this.rowToExecution(row) : null
  }

  /**
   * Record execution intent before a tool runs. Duplicate calls with the
   * same execution ID are a no-op returning the existing row, which is
   * what prevents duplicate journal entries when a Code Mode suspend
   * re-fires the before hook for a verified-idempotent call.
   */
  startExecution(input: StartExecutionInput): { execution: ToolExecution; created: boolean } {
    const id = requireId(input.id, "executionID")
    const at = nowIso()
    return this.transaction(() => {
      this.ensureSessionIfMissing(input.sessionID, input.projectID)
      const result = this.prepare(
        `INSERT INTO tool_executions (
           id, session_id, project_id, tool, agent, message_id, state, side_effect,
           idempotency_key, idempotent_verified, compensation, input_summary, input_hash,
           approval_state, started_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, 'intent', ?, ?, ?, ?, ?, ?, 'none', ?, ?)
         ON CONFLICT(id) DO NOTHING`,
      ).run(
        nz(id),
        nz(requireId(input.sessionID, "sessionID")),
        nz(requireId(input.projectID, "projectID")),
        nz(input.tool),
        nz(input.agent ?? null),
        nz(input.messageID ?? null),
        nz(input.sideEffect),
        nz(input.idempotencyKey ?? null),
        nz(input.idempotentVerified ? 1 : 0),
        nz(input.compensation ?? null),
        nz(input.inputSummary ?? null),
        nz(input.inputHash ?? null),
        nz(at),
        nz(at),
      )
      const execution = this.getExecution(id)
      if (!execution) throw new Error(`tool execution ${id} was not recorded`)
      return { execution, created: Number(result.changes ?? 0) === 1 }
    })
  }

  markExecutionRunning(id: string): ToolExecution | null {
    return this.settleExecution(id, "running", {})
  }

  completeExecution(id: string, outcome: { resultSummary?: string; resultHash?: string }): ToolExecution | null {
    return this.settleExecution(id, "completed", outcome)
  }

  failExecution(id: string, outcome: { error?: string; resultSummary?: string; resultHash?: string }): ToolExecution | null {
    return this.settleExecution(id, "failed", outcome)
  }

  private settleExecution(
    id: string,
    state: ExecutionState,
    outcome: { resultSummary?: string; resultHash?: string; error?: string },
  ): ToolExecution | null {
    const at = nowIso()
    return this.transaction(() => {
      const existing = this.getExecution(id)
      if (!existing) return null
      // Terminal states are sticky: a repeated after-hook settle (for
      // example after a Code Mode resume) never rewrites recorded history.
      if (existing.state === "completed" || existing.state === "failed") return existing
      this.prepare(
        `UPDATE tool_executions
         SET state = ?, result_summary = COALESCE(?, result_summary), result_hash = COALESCE(?, result_hash),
             error = COALESCE(?, error), updated_at = ?,
             completed_at = CASE WHEN ? IN ('completed', 'failed') THEN ? ELSE completed_at END
         WHERE id = ?`,
      ).run(nz(state), nz(outcome.resultSummary ?? null), nz(outcome.resultHash ?? null), nz(outcome.error ?? null), nz(at), nz(state), nz(at), nz(id))
      return this.getExecution(id)
    })
  }

  /**
   * Mark every still-open execution of a session interrupted. Called at
   * boot (previous process died) and on session interruption/failure
   * events. Returns the affected execution IDs, oldest first.
   */
  markSessionInterrupted(sessionID: string): string[] {
    const at = nowIso()
    return this.transaction(() => {
      const open = this.listExecutions(sessionID, { states: ["intent", "running"] })
      if (open.length > 0) {
        this.prepare(
          `UPDATE tool_executions SET state = 'interrupted', updated_at = ?
           WHERE session_id = ? AND state IN ('intent', 'running')`,
        ).run(nz(at), nz(requireId(sessionID, "sessionID")))
      }
      return open.map((execution) => execution.id)
    })
  }

  /** Sessions that still have open (uncertain) executions. */
  listOpenSessions(): string[] {
    const rows = this.prepare(
      `SELECT DISTINCT session_id FROM tool_executions
       WHERE state IN ('intent', 'running', 'interrupted')
       ORDER BY session_id`,
    ).all() as { session_id: string }[]
    return rows.map((row) => row.session_id)
  }

  listExecutions(
    sessionID: string,
    options: { states?: readonly ExecutionState[]; limit?: number } = {},
  ): ToolExecution[] {
    const limit = options.limit === undefined ? -1 : Math.max(0, Math.trunc(options.limit))
    const states = options.states && options.states.length > 0 ? options.states : null
    const placeholders = states ? states.map(() => "?").join(", ") : ""
    const sql = states
      ? `${this.executionSelect} WHERE session_id = ? AND state IN (${placeholders}) ORDER BY started_at, id LIMIT ?`
      : `${this.executionSelect} WHERE session_id = ? ORDER BY started_at, id LIMIT ?`
    const params: ReadonlyArray<unknown> = states
      ? [requireId(sessionID, "sessionID"), ...states, nz(limit)]
      : [requireId(sessionID, "sessionID"), nz(limit)]
    const rows = this.prepare(sql).all(...params) as Record<string, unknown>[]
    return rows.map((row) => this.rowToExecution(row))
  }

  countExecutions(sessionID: string, states?: readonly ExecutionState[]): number {
    if (states && states.length > 0) {
      const placeholders = states.map(() => "?").join(", ")
      const row = this.prepare(
        `SELECT COUNT(*) AS c FROM tool_executions WHERE session_id = ? AND state IN (${placeholders})`,
      ).get(requireId(sessionID, "sessionID"), ...states) as { c: number } | undefined
      return Number(row?.c ?? 0)
    }
    const row = this.prepare("SELECT COUNT(*) AS c FROM tool_executions WHERE session_id = ?").get(
      requireId(sessionID, "sessionID"),
    ) as { c: number } | undefined
    return Number(row?.c ?? 0)
  }

  /** Record a user's approval decision for an uncertain execution. */
  setExecutionApproval(id: string, approval: "approved" | "denied" | "pending"): ToolExecution | null {
    const at = nowIso()
    return this.transaction(() => {
      const existing = this.getExecution(id)
      if (!existing) return null
      this.prepare("UPDATE tool_executions SET approval_state = ?, updated_at = ? WHERE id = ?").run(
        nz(approval),
        nz(at),
        nz(id),
      )
      return this.getExecution(id)
    })
  }

  // ---------------------------------------------------------------- resume plans

  saveResumePlan(plan: ResumePlan): void {
    this.ensureSessionIfMissing(plan.sessionID, plan.projectID)
    const at = plan.createdAt || nowIso()
    this.prepare(
      `INSERT INTO resume_plans (session_id, project_id, classification, plan_json, checkpoint_updated_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(session_id) DO UPDATE SET
         project_id = excluded.project_id,
         classification = excluded.classification,
         plan_json = excluded.plan_json,
         checkpoint_updated_at = excluded.checkpoint_updated_at,
         updated_at = excluded.updated_at`,
    ).run(
      nz(requireId(plan.sessionID, "sessionID")),
      nz(requireId(plan.projectID, "projectID")),
      nz(plan.classification),
      nz(JSON.stringify(plan)),
      nz(plan.checkpointUpdatedAt),
      nz(at),
      nz(at),
    )
  }

  getResumePlan(sessionID: string): ResumePlan | null {
    const row = this.prepare(
      "SELECT plan_json FROM resume_plans WHERE session_id = ?",
    ).get(requireId(sessionID, "sessionID")) as { plan_json: string } | undefined
    if (!row) return null
    try {
      return JSON.parse(row.plan_json) as ResumePlan
    } catch {
      return null
    }
  }

  /** Retention (Stage 6): completed/failed executions older than cutoff. Open/interrupted rows are never candidates. */
  listPurgeCandidates(cutoffISO: string): Array<{ id: string; sessionID: string; createdAt: string }> {
    const rows = this.prepare(
      `SELECT id, session_id, started_at FROM tool_executions
       WHERE state IN ('completed', 'failed') AND COALESCE(completed_at, started_at) < ?
       ORDER BY started_at`,
    ).all(nz(cutoffISO)) as Array<{ id: string; session_id: string; started_at: string }>
    return rows.map((r) => ({ id: r.id, sessionID: r.session_id, createdAt: r.started_at }))
  }

  /** Transactional purge of the given execution IDs (re-validates terminal state). */
  purgeExecutions(ids: readonly string[]): number {
    return this.transaction(() => {
      let removed = 0
      const stmt = this.prepare("DELETE FROM tool_executions WHERE id = ? AND state IN ('completed', 'failed')")
      for (const id of ids) removed += Number(stmt.run(nz(id)).changes ?? 0)
      return removed
    })
  }

  // -------------------------------------------------------------------- ledger

  hasMigration(id: string): boolean {
    const row = this.prepare("SELECT 1 AS present FROM migrations WHERE id = ?").get(nz(id)) as
      | { present: number }
      | undefined
    return row !== undefined
  }

  recordMigration(id: string, projectID: string | null, details?: unknown): void {
    this.prepare("INSERT OR REPLACE INTO migrations (id, project_id, applied_at, details) VALUES (?, ?, ?, ?)").run(
      nz(id),
      nz(projectID),
      nz(nowIso()),
      nz(details === undefined ? null : JSON.stringify(details)),
    )
  }
}

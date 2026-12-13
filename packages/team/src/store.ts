/**
 * SQLite-backed team storage in a separate `team.db`.
 *
 * Follows the Stage 3 checkpoint store conventions (adapted from
 * checkpoint-orchestrator/ensemble patterns, MIT): built-in driver
 * (`node:sqlite` with `bun:sqlite` fallback), WAL, `busy_timeout`,
 * `BEGIN IMMEDIATE` transactions with savepoint nesting, forward-only
 * `PRAGMA user_version` migrations in one transaction, integrity checks,
 * owner-only permissions, parameterized SQL, session-scoped invariants.
 * SQL stays within SQLite 3.39.4.
 */
import { chmodSync, existsSync, mkdirSync, statSync } from "node:fs"
import { basename, dirname, join } from "node:path"
import { CONNECTION_PRAGMAS, LATEST_SCHEMA_VERSION, MIGRATIONS } from "./schema.js"
import type {
  IntegrationProposal,
  Member,
  ProposalStatus,
  Team,
  TeamEvent,
  TeamMessage,
  TeamStatus,
  TeamTask,
} from "./types.js"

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
  integrityCheckOnOpen?: boolean
  readOnly?: boolean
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

export class TeamStore {
  private readonly db: DriverLike
  private readonly dbPath: string
  private readonly statements = new Map<string, StatementLike>()
  private txDepth = 0
  private closed = false
  private readonly journalMode: string
  readonly readOnly: boolean

  private constructor(db: DriverLike, dbPath: string, options: StoreOptions = {}) {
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

  static async open(dbPath: string, options: StoreOptions = {}): Promise<TeamStore> {
    if (!options.readOnly && !isMemoryPath(dbPath)) mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 })
    if (options.readOnly && !isMemoryPath(dbPath) && !existsSync(dbPath)) {
      throw new Error(`team database not found: ${dbPath}`)
    }
    let db: DriverLike
    try {
      db = await openDriver(dbPath, options.readOnly === true)
    } catch (error) {
      throw new Error(
        `Failed to open team database at ${dbPath}: ${error instanceof Error ? error.message : String(error)}`,
      )
    }
    try {
      return new TeamStore(db, dbPath, options)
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
          `Team database schema is v${current} but this build expects v${LATEST_SCHEMA_VERSION}. Refusing to run with an incompatible database: ${this.dbPath}`,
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
      if (result !== "ok") console.error(`[cccode-team] integrity_check reported: ${result}`)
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

  // --------------------------------------------------------------------- teams

  insertTeam(team: Team): void {
    this.prepare(
      `INSERT INTO teams (id, name, project_id, project_directory, lead_session_id, lead_agent, status,
         checkpoint_ref, recovery_note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      nz(team.id), nz(team.name), nz(team.projectID), nz(team.projectDirectory), nz(team.leadSessionID),
      nz(team.leadAgent ?? null), nz(team.status), nz(team.checkpointRef ?? null), nz(team.recoveryNote ?? null),
      nz(team.createdAt), nz(team.updatedAt),
    )
  }

  private rowToTeam(row: Record<string, unknown>): Team {
    const str = (v: unknown): string | undefined => (v === null || v === undefined ? undefined : String(v))
    return {
      id: String(row.id),
      name: String(row.name),
      projectID: String(row.project_id),
      projectDirectory: String(row.project_directory),
      leadSessionID: String(row.lead_session_id),
      leadAgent: str(row.lead_agent),
      status: String(row.status) as TeamStatus,
      checkpointRef: str(row.checkpoint_ref),
      recoveryNote: str(row.recovery_note),
      lastWakeAt: str(row.last_wake_at) ?? null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }
  }

  private teamSelect = `SELECT id, name, project_id, project_directory, lead_session_id, lead_agent, status,
      checkpoint_ref, recovery_note, last_wake_at, created_at, updated_at FROM teams`

  getTeam(id: string): Team | null {
    const row = this.prepare(`${this.teamSelect} WHERE id = ?`).get(requireId(id, "teamID")) as
      | Record<string, unknown>
      | undefined
    return row ? this.rowToTeam(row) : null
  }

  getTeamByLeadSession(sessionID: string): Team | null {
    const row = this.prepare(`${this.teamSelect} WHERE lead_session_id = ? ORDER BY created_at DESC LIMIT 1`).get(
      requireId(sessionID, "sessionID"),
    ) as Record<string, unknown> | undefined
    return row ? this.rowToTeam(row) : null
  }

  listTeams(options: { leadSessionID?: string; statuses?: readonly TeamStatus[]; activeOnly?: boolean } = {}): Team[] {
    const clauses: string[] = []
    const params: unknown[] = []
    if (options.leadSessionID !== undefined) {
      clauses.push("lead_session_id = ?")
      params.push(options.leadSessionID)
    }
    if (options.activeOnly) clauses.push("status NOT IN ('archived', 'cancelled', 'completed')")
    if (options.statuses && options.statuses.length > 0) {
      clauses.push(`status IN (${options.statuses.map(() => "?").join(", ")})`)
      params.push(...options.statuses)
    }
    const sql = `${this.teamSelect}${clauses.length ? ` WHERE ${clauses.join(" AND ")}` : ""} ORDER BY created_at`
    return (this.prepare(sql).all(...params) as Record<string, unknown>[]).map((r) => this.rowToTeam(r))
  }

  updateTeam(id: string, patch: Partial<Pick<Team, "status" | "checkpointRef" | "recoveryNote" | "lastWakeAt">>): Team | null {
    const at = nowIso()
    return this.transaction(() => {
      const current = this.getTeam(id)
      if (!current) return null
      const next: Team = { ...current, ...patch, updatedAt: at }
      this.prepare(
        `UPDATE teams SET status = ?, checkpoint_ref = ?, recovery_note = ?, last_wake_at = ?, updated_at = ? WHERE id = ?`,
      ).run(nz(next.status), nz(next.checkpointRef ?? null), nz(next.recoveryNote ?? null), nz(next.lastWakeAt), nz(at), nz(id))
      return this.getTeam(id)
    })
  }

  // ------------------------------------------------------------------- members

  insertMember(member: Member): void {
    this.prepare(
      `INSERT INTO team_members (team_id, name, session_id, agent, role, status, execution_status, model,
         worktree_dir, worktree_branch, base_commit, preserved_branch, checkpoint_ref, current_task_id,
         recovery_note, last_activity_at, last_nudged_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      nz(member.teamID), nz(member.name), nz(member.sessionID), nz(member.agent), nz(member.role),
      nz(member.status), nz(member.executionStatus), nz(member.model ?? null), nz(member.worktreeDir ?? null),
      nz(member.worktreeBranch ?? null), nz(member.baseCommit ?? null), nz(member.preservedBranch ?? null),
      nz(member.checkpointRef ?? null), nz(member.currentTaskID ?? null), nz(member.recoveryNote ?? null),
      nz(member.lastActivityAt), nz(member.lastNudgedAt ?? null), nz(member.createdAt), nz(member.updatedAt),
    )
  }

  private rowToMember(row: Record<string, unknown>): Member {
    const str = (v: unknown): string | undefined => (v === null || v === undefined ? undefined : String(v))
    return {
      teamID: String(row.team_id),
      name: String(row.name),
      sessionID: String(row.session_id),
      agent: String(row.agent),
      role: String(row.role) as Member["role"],
      status: String(row.status) as Member["status"],
      executionStatus: String(row.execution_status) as Member["executionStatus"],
      model: str(row.model),
      worktreeDir: str(row.worktree_dir),
      worktreeBranch: str(row.worktree_branch),
      baseCommit: str(row.base_commit),
      preservedBranch: str(row.preserved_branch),
      checkpointRef: str(row.checkpoint_ref),
      currentTaskID: str(row.current_task_id),
      recoveryNote: str(row.recovery_note),
      lastActivityAt: String(row.last_activity_at),
      lastNudgedAt: str(row.last_nudged_at),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }
  }

  private memberSelect = `SELECT team_id, name, session_id, agent, role, status, execution_status, model,
      worktree_dir, worktree_branch, base_commit, preserved_branch, checkpoint_ref, current_task_id,
      recovery_note, last_activity_at, last_nudged_at, created_at, updated_at FROM team_members`

  getMember(teamID: string, name: string): Member | null {
    const row = this.prepare(`${this.memberSelect} WHERE team_id = ? AND name = ?`).get(
      requireId(teamID, "teamID"),
      requireId(name, "memberName"),
    ) as Record<string, unknown> | undefined
    return row ? this.rowToMember(row) : null
  }

  getMemberBySession(sessionID: string): Member | null {
    const row = this.prepare(`${this.memberSelect} WHERE session_id = ? ORDER BY created_at DESC LIMIT 1`).get(
      requireId(sessionID, "sessionID"),
    ) as Record<string, unknown> | undefined
    return row ? this.rowToMember(row) : null
  }

  listMembers(teamID: string): Member[] {
    const rows = this.prepare(`${this.memberSelect} WHERE team_id = ? ORDER BY created_at`).all(
      requireId(teamID, "teamID"),
    ) as Record<string, unknown>[]
    return rows.map((r) => this.rowToMember(r))
  }

  updateMember(
    teamID: string,
    name: string,
    patch: Partial<
      Pick<
        Member,
        | "status" | "executionStatus" | "model" | "worktreeDir" | "worktreeBranch" | "baseCommit"
        | "preservedBranch" | "checkpointRef" | "currentTaskID" | "recoveryNote" | "lastActivityAt" | "lastNudgedAt"
      >
    >,
  ): Member | null {
    const at = nowIso()
    return this.transaction(() => {
      const current = this.getMember(teamID, name)
      if (!current) return null
      const next: Member = { ...current, ...patch, updatedAt: at }
      this.prepare(
        `UPDATE team_members SET status = ?, execution_status = ?, model = ?, worktree_dir = ?,
           worktree_branch = ?, base_commit = ?, preserved_branch = ?, checkpoint_ref = ?, current_task_id = ?,
           recovery_note = ?, last_activity_at = ?, last_nudged_at = ?, updated_at = ?
         WHERE team_id = ? AND name = ?`,
      ).run(
        nz(next.status), nz(next.executionStatus), nz(next.model ?? null), nz(next.worktreeDir ?? null),
        nz(next.worktreeBranch ?? null), nz(next.baseCommit ?? null), nz(next.preservedBranch ?? null),
        nz(next.checkpointRef ?? null), nz(next.currentTaskID ?? null), nz(next.recoveryNote ?? null),
        nz(next.lastActivityAt), nz(next.lastNudgedAt ?? null), nz(at), nz(teamID), nz(name),
      )
      return this.getMember(teamID, name)
    })
  }

  countMembers(teamID: string): number {
    const row = this.prepare("SELECT COUNT(*) AS c FROM team_members WHERE team_id = ?").get(
      requireId(teamID, "teamID"),
    ) as { c: number } | undefined
    return Number(row?.c ?? 0)
  }

  // --------------------------------------------------------------------- tasks

  insertTask(task: TeamTask): void {
    this.prepare(
      `INSERT INTO team_tasks (id, team_id, title, description, status, priority, assignee, depends_on,
         files, worktree_dir, result_summary, error, checkpoint_ref, retry_count, created_at, updated_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      nz(task.id), nz(task.teamID), nz(task.title), nz(task.description), nz(task.status), nz(task.priority),
      nz(task.assignee ?? null), nz(JSON.stringify(task.dependsOn)), nz(JSON.stringify(task.files)),
      nz(task.worktreeDir ?? null), nz(task.resultSummary ?? null), nz(task.error ?? null),
      nz(task.checkpointRef ?? null), nz(task.retryCount), nz(task.createdAt), nz(task.updatedAt),
      nz(task.completedAt ?? null),
    )
  }

  private rowToTask(row: Record<string, unknown>): TeamTask {
    const str = (v: unknown): string | undefined => (v === null || v === undefined ? undefined : String(v))
    return {
      id: String(row.id),
      teamID: String(row.team_id),
      title: String(row.title),
      description: String(row.description ?? ""),
      status: String(row.status) as TeamTask["status"],
      priority: String(row.priority) as TeamTask["priority"],
      assignee: str(row.assignee),
      dependsOn: parseList(row.depends_on),
      files: parseList(row.files),
      worktreeDir: str(row.worktree_dir),
      resultSummary: str(row.result_summary),
      error: str(row.error),
      checkpointRef: str(row.checkpoint_ref),
      retryCount: Number(row.retry_count ?? 0),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      completedAt: str(row.completed_at),
    }
  }

  private taskSelect = `SELECT id, team_id, title, description, status, priority, assignee, depends_on, files,
      worktree_dir, result_summary, error, checkpoint_ref, retry_count, created_at, updated_at, completed_at
    FROM team_tasks`

  getTask(id: string): TeamTask | null {
    const row = this.prepare(`${this.taskSelect} WHERE id = ?`).get(requireId(id, "taskID")) as
      | Record<string, unknown>
      | undefined
    return row ? this.rowToTask(row) : null
  }

  listTasks(teamID: string): TeamTask[] {
    const rows = this.prepare(`${this.taskSelect} WHERE team_id = ? ORDER BY created_at, id`).all(
      requireId(teamID, "teamID"),
    ) as Record<string, unknown>[]
    return rows.map((r) => this.rowToTask(r))
  }

  updateTask(
    id: string,
    patch: Partial<Pick<TeamTask, "status" | "priority" | "assignee" | "dependsOn" | "files" | "worktreeDir" | "resultSummary" | "error" | "checkpointRef" | "retryCount" | "completedAt">>,
  ): TeamTask | null {
    const at = nowIso()
    return this.transaction(() => {
      const current = this.getTask(id)
      if (!current) return null
      const next: TeamTask = { ...current, ...patch, updatedAt: at }
      this.prepare(
        `UPDATE team_tasks SET status = ?, priority = ?, assignee = ?, depends_on = ?, files = ?,
           worktree_dir = ?, result_summary = ?, error = ?, checkpoint_ref = ?, retry_count = ?,
           updated_at = ?, completed_at = ? WHERE id = ?`,
      ).run(
        nz(next.status), nz(next.priority), nz(next.assignee ?? null), nz(JSON.stringify(next.dependsOn)),
        nz(JSON.stringify(next.files)), nz(next.worktreeDir ?? null), nz(next.resultSummary ?? null),
        nz(next.error ?? null), nz(next.checkpointRef ?? null), nz(next.retryCount), nz(at),
        nz(next.completedAt ?? null), nz(id),
      )
      return this.getTask(id)
    })
  }

  /**
   * Atomic claim: only succeeds when the row is still ready/pending, so two
   * agents racing the same task cannot both win.
   */
  claimTaskRow(taskID: string, assignee: string): boolean {
    const at = nowIso()
    const result = this.prepare(
      `UPDATE team_tasks SET status = 'assigned', assignee = ?, updated_at = ?
       WHERE id = ? AND status IN ('ready', 'pending')`,
    ).run(nz(assignee), nz(at), nz(requireId(taskID, "taskID")))
    return Number(result.changes ?? 0) === 1
  }

  countTasks(teamID: string): number {
    const row = this.prepare("SELECT COUNT(*) AS c FROM team_tasks WHERE team_id = ?").get(
      requireId(teamID, "teamID"),
    ) as { c: number } | undefined
    return Number(row?.c ?? 0)
  }

  // ------------------------------------------------------------------ messages

  insertMessage(message: TeamMessage): void {
    this.prepare(
      `INSERT INTO team_messages (id, team_id, sender_name, sender_session_id, recipient_name, type, task_id,
         content, delivered, read, wake_suppressed, created_at, delivered_at, read_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      nz(message.id), nz(message.teamID), nz(message.senderName), nz(message.senderSessionID),
      nz(message.recipientName), nz(message.type), nz(message.taskID ?? null), nz(message.content),
      nz(message.delivered ? 1 : 0), nz(message.read ? 1 : 0), nz(0), nz(message.createdAt),
      nz(message.deliveredAt ?? null), nz(message.readAt ?? null),
    )
  }

  private rowToMessage(row: Record<string, unknown>): TeamMessage {
    const str = (v: unknown): string | undefined => (v === null || v === undefined ? undefined : String(v))
    return {
      id: String(row.id),
      teamID: String(row.team_id),
      senderName: String(row.sender_name),
      senderSessionID: String(row.sender_session_id),
      recipientName: String(row.recipient_name),
      type: String(row.type) as TeamMessage["type"],
      taskID: str(row.task_id),
      content: String(row.content),
      delivered: Number(row.delivered ?? 0) === 1,
      read: Number(row.read ?? 0) === 1,
      createdAt: String(row.created_at),
      deliveredAt: str(row.delivered_at),
      readAt: str(row.read_at),
    }
  }

  private messageSelect = `SELECT id, team_id, sender_name, sender_session_id, recipient_name, type, task_id,
      content, delivered, read, created_at, delivered_at, read_at FROM team_messages`

  getMessage(id: string): TeamMessage | null {
    const row = this.prepare(`${this.messageSelect} WHERE id = ?`).get(requireId(id, "messageID")) as
      | Record<string, unknown>
      | undefined
    return row ? this.rowToMessage(row) : null
  }

  listMessages(
    teamID: string,
    options: { recipientName?: string; undeliveredOnly?: boolean; limit?: number } = {},
  ): TeamMessage[] {
    const clauses = ["team_id = ?"]
    const params: unknown[] = [requireId(teamID, "teamID")]
    if (options.recipientName !== undefined) {
      clauses.push("recipient_name = ?")
      params.push(options.recipientName)
    }
    if (options.undeliveredOnly) clauses.push("delivered = 0")
    const limit = options.limit === undefined ? -1 : Math.max(0, Math.trunc(options.limit))
    params.push(nz(limit))
    const rows = this.prepare(
      `${this.messageSelect} WHERE ${clauses.join(" AND ")} ORDER BY created_at, id LIMIT ?`,
    ).all(...params) as Record<string, unknown>[]
    return rows.map((r) => this.rowToMessage(r))
  }

  markDelivered(id: string): void {
    this.prepare("UPDATE team_messages SET delivered = 1, delivered_at = ? WHERE id = ?").run(nz(nowIso()), nz(id))
  }

  markRead(id: string): void {
    this.prepare("UPDATE team_messages SET read = 1, read_at = COALESCE(read_at, ?) WHERE id = ?").run(nz(nowIso()), nz(id))
  }

  countUnread(teamID: string, recipientName: string): number {
    const row = this.prepare(
      "SELECT COUNT(*) AS c FROM team_messages WHERE team_id = ? AND recipient_name = ? AND read = 0",
    ).get(requireId(teamID, "teamID"), requireId(recipientName, "recipientName")) as { c: number } | undefined
    return Number(row?.c ?? 0)
  }

  // ----------------------------------------------------------------- proposals

  insertProposal(proposal: IntegrationProposal): void {
    this.prepare(
      `INSERT INTO integration_proposals (id, team_id, member_name, branch, base_commit, target_branch,
         target_head, diff_summary, status, created_at, updated_at, decided_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      nz(proposal.id), nz(proposal.teamID), nz(proposal.memberName), nz(proposal.branch),
      nz(proposal.baseCommit), nz(proposal.targetBranch), nz(proposal.targetHead ?? null),
      nz(proposal.diffSummary), nz(proposal.status), nz(proposal.createdAt), nz(proposal.updatedAt),
      nz(proposal.decidedAt ?? null),
    )
  }

  private rowToProposal(row: Record<string, unknown>): IntegrationProposal {
    const str = (v: unknown): string | undefined => (v === null || v === undefined ? undefined : String(v))
    return {
      id: String(row.id),
      teamID: String(row.team_id),
      memberName: String(row.member_name),
      branch: String(row.branch),
      baseCommit: String(row.base_commit),
      targetBranch: String(row.target_branch),
      targetHead: str(row.target_head),
      diffSummary: String(row.diff_summary ?? ""),
      status: String(row.status) as ProposalStatus,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      decidedAt: str(row.decided_at),
    }
  }

  private proposalSelect = `SELECT id, team_id, member_name, branch, base_commit, target_branch, target_head,
      diff_summary, status, created_at, updated_at, decided_at FROM integration_proposals`

  getProposal(id: string): IntegrationProposal | null {
    const row = this.prepare(`${this.proposalSelect} WHERE id = ?`).get(requireId(id, "proposalID")) as
      | Record<string, unknown>
      | undefined
    return row ? this.rowToProposal(row) : null
  }

  listProposals(teamID: string): IntegrationProposal[] {
    const rows = this.prepare(`${this.proposalSelect} WHERE team_id = ? ORDER BY created_at`).all(
      requireId(teamID, "teamID"),
    ) as Record<string, unknown>[]
    return rows.map((r) => this.rowToProposal(r))
  }

  updateProposal(id: string, patch: Partial<Pick<IntegrationProposal, "status" | "targetHead" | "diffSummary" | "decidedAt">>): IntegrationProposal | null {
    const at = nowIso()
    return this.transaction(() => {
      const current = this.getProposal(id)
      if (!current) return null
      const next: IntegrationProposal = { ...current, ...patch, updatedAt: at }
      this.prepare(
        `UPDATE integration_proposals SET status = ?, target_head = ?, diff_summary = ?, decided_at = ?, updated_at = ? WHERE id = ?`,
      ).run(nz(next.status), nz(next.targetHead ?? null), nz(next.diffSummary), nz(next.decidedAt ?? null), nz(at), nz(id))
      return this.getProposal(id)
    })
  }

  // --------------------------------------------------------------------- events

  insertEvent(teamID: string, kind: string, actor: string, detail = ""): void {
    this.prepare("INSERT INTO team_events (team_id, kind, actor, detail, created_at) VALUES (?, ?, ?, ?, ?)").run(
      nz(teamID), nz(kind), nz(actor), nz(detail), nz(nowIso()),
    )
  }

  listEvents(teamID: string, limit = 200): TeamEvent[] {
    const rows = this.prepare(
      "SELECT id, team_id, kind, actor, detail, created_at FROM team_events WHERE team_id = ? ORDER BY id DESC LIMIT ?",
    ).all(requireId(teamID, "teamID"), nz(Math.max(1, Math.trunc(limit)))) as Record<string, unknown>[]
    return rows.map((r) => ({
      id: Number(r.id),
      teamID: String(r.team_id),
      kind: String(r.kind),
      actor: String(r.actor),
      detail: String(r.detail ?? ""),
      createdAt: String(r.created_at),
    }))
  }

  /** Retention (Stage 6): delivered+read messages in terminal teams older than cutoff. */
  listPurgeCandidates(cutoffISO: string): Array<{ id: string; teamID: string; createdAt: string }> {
    const rows = this.prepare(
      `SELECT m.id, m.team_id, m.created_at FROM team_messages m
       JOIN teams t ON t.id = m.team_id
       WHERE m.delivered = 1 AND m.read = 1 AND m.created_at < ?
         AND t.status IN ('archived', 'completed', 'cancelled')
       ORDER BY m.created_at`,
    ).all(nz(cutoffISO)) as Array<{ id: string; team_id: string; created_at: string }>
    return rows.map((r) => ({ id: r.id, teamID: r.team_id, createdAt: r.created_at }))
  }

  purgeMessages(ids: readonly string[]): number {
    return this.transaction(() => {
      let removed = 0
      const stmt = this.prepare(
        `DELETE FROM team_messages WHERE id = ? AND delivered = 1 AND read = 1
           AND team_id IN (SELECT id FROM teams WHERE status IN ('archived', 'completed', 'cancelled'))`,
      )
      for (const id of ids) removed += Number(stmt.run(nz(id)).changes ?? 0)
      return removed
    })
  }

  diagnostics(): { databasePath: string; schemaVersion: number; journalMode: string; integrity: string; foreignKeyViolations: number } {
    return {
      databasePath: this.dbPath,
      schemaVersion: this.schemaVersion,
      journalMode: this.journalMode,
      integrity: this.integrityCheck(),
      foreignKeyViolations: this.foreignKeyCheck(),
    }
  }
}

export * as CheckpointSchema from "./schema.js"

/**
 * SQLite schema definition and forward-only migrations for `checkpoint.db`.
 *
 * Versioning uses `PRAGMA user_version`. Every migration is additive and
 * runs inside one `BEGIN IMMEDIATE` transaction, so a failed or interrupted
 * migration leaves the previous version intact. SQL stays within SQLite
 * 3.39.4 (the macOS 13 floor in `packages/core/AGENTS.md`): no `->`/`->>`
 * operators, no `unixepoch()`, no `jsonb` functions.
 *
 * v1–v2 are the upstream checkpoint-orchestrator schema (MIT); v3 adds the
 * CCcode tool-execution journal and persisted resume plans.
 */

export interface Migration {
  version: number
  statements: string[]
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    statements: [
      `CREATE TABLE projects (
         id          TEXT PRIMARY KEY,
         directory   TEXT NOT NULL,
         canonical   TEXT,
         created_at  TEXT NOT NULL,
         updated_at  TEXT NOT NULL
       )`,
      `CREATE UNIQUE INDEX idx_projects_directory ON projects(directory)`,

      `CREATE TABLE sessions (
         id          TEXT PRIMARY KEY,
         project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
         parent_id   TEXT,
         title       TEXT,
         created_at  TEXT NOT NULL,
         updated_at  TEXT NOT NULL
       )`,
      `CREATE INDEX idx_sessions_project ON sessions(project_id)`,
      `CREATE INDEX idx_sessions_parent ON sessions(parent_id)`,
      // Lets child tables reference the (session, project) pair, so a checkpoint
      // can never claim a project its session does not belong to.
      `CREATE UNIQUE INDEX idx_sessions_id_project ON sessions(id, project_id)`,

      `CREATE TABLE checkpoints (
         session_id      TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
         project_id      TEXT NOT NULL,
         title           TEXT,
         objective       TEXT,
         status          TEXT,
         summary         TEXT,
         current_plan    TEXT NOT NULL DEFAULT '[]',
         completed_steps TEXT NOT NULL DEFAULT '[]',
         next_steps      TEXT NOT NULL DEFAULT '[]',
         blockers        TEXT NOT NULL DEFAULT '[]',
         files_touched   TEXT NOT NULL DEFAULT '[]',
         notes           TEXT NOT NULL DEFAULT '[]',
         schema_version  INTEGER NOT NULL,
         synthesized     INTEGER NOT NULL DEFAULT 0,
         created_at      TEXT NOT NULL,
         updated_at      TEXT NOT NULL,
         FOREIGN KEY (session_id, project_id) REFERENCES sessions(id, project_id)
           ON DELETE CASCADE ON UPDATE CASCADE
       )`,
      `CREATE INDEX idx_checkpoints_project ON checkpoints(project_id)`,

      `CREATE TABLE snapshots (
         id             INTEGER PRIMARY KEY AUTOINCREMENT,
         session_id     TEXT NOT NULL,
         project_id     TEXT NOT NULL,
         name           TEXT NOT NULL,
         kind           TEXT NOT NULL,
         captured_at    TEXT NOT NULL,
         payload        TEXT NOT NULL,
         schema_version INTEGER NOT NULL,
         restored_at    TEXT,
         FOREIGN KEY (session_id, project_id) REFERENCES sessions(id, project_id)
           ON DELETE CASCADE ON UPDATE CASCADE
       )`,
      `CREATE UNIQUE INDEX idx_snapshots_session_name ON snapshots(session_id, name)`,
      `CREATE INDEX idx_snapshots_session_time ON snapshots(session_id, captured_at DESC, id DESC)`,

      `CREATE TABLE session_runtime (
         session_id          TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
         messages_since_save INTEGER NOT NULL DEFAULT 0,
         last_injected_hash  TEXT NOT NULL DEFAULT '',
         last_autosave_at    TEXT,
         updated_at          TEXT NOT NULL
       )`,

      `CREATE TABLE migrations (
         id         TEXT PRIMARY KEY,
         project_id TEXT,
         applied_at TEXT NOT NULL,
         details    TEXT
       )`,
    ],
  },
  {
    version: 2,
    statements: [
      // Project identity is the `id`, not the directory. A host can hand two
      // project ids the same canonical directory — a checkout plus a worktree
      // of it, or a repository that moved — and the UNIQUE(directory) index
      // turned that into a hard constraint failure on every write path.
      `DROP INDEX IF EXISTS idx_projects_directory`,
      `CREATE INDEX idx_projects_directory ON projects(directory)`,
    ],
  },
  {
    version: 3,
    statements: [
      // Durable tool-execution journal: one row per tool call, written at the
      // execute.before hook and settled at execute.after. Inputs/results are
      // stored as redacted summaries plus SHA-256 hashes, never raw payloads.
      `CREATE TABLE tool_executions (
         id                    TEXT PRIMARY KEY,
         session_id            TEXT NOT NULL,
         project_id            TEXT NOT NULL,
         tool                  TEXT NOT NULL,
         agent                 TEXT,
         message_id            TEXT,
         state                 TEXT NOT NULL,
         side_effect           TEXT NOT NULL,
         idempotency_key       TEXT,
         idempotent_verified   INTEGER NOT NULL DEFAULT 0,
         compensation          TEXT,
         input_summary         TEXT,
         input_hash            TEXT,
         result_summary        TEXT,
         result_hash           TEXT,
         error                 TEXT,
         approval_state        TEXT NOT NULL DEFAULT 'none',
         started_at            TEXT NOT NULL,
         updated_at            TEXT NOT NULL,
         completed_at          TEXT,
         FOREIGN KEY (session_id, project_id) REFERENCES sessions(id, project_id)
           ON DELETE CASCADE ON UPDATE CASCADE
       )`,
      `CREATE INDEX idx_tool_executions_session_state ON tool_executions(session_id, state, started_at)`,
      `CREATE INDEX idx_tool_executions_open ON tool_executions(state, started_at)`,
      `CREATE INDEX idx_tool_executions_idempotency ON tool_executions(session_id, idempotency_key)`,

      // Latest recovery plan per session, persisted at boot scan and on
      // demand so a restart can show exactly what recovery decided.
      `CREATE TABLE resume_plans (
         session_id             TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
         project_id             TEXT NOT NULL,
         classification         TEXT NOT NULL,
         plan_json              TEXT NOT NULL,
         checkpoint_updated_at  TEXT,
         created_at             TEXT NOT NULL,
         updated_at             TEXT NOT NULL,
         FOREIGN KEY (session_id, project_id) REFERENCES sessions(id, project_id)
           ON DELETE CASCADE ON UPDATE CASCADE
       )`,
      `CREATE INDEX idx_resume_plans_project ON resume_plans(project_id)`,
    ],
  },
]

export const LATEST_SCHEMA_VERSION = MIGRATIONS.reduce((max, m) => Math.max(max, m.version), 0)

/** Statements applied to every connection regardless of schema version. */
export const CONNECTION_PRAGMAS: readonly string[] = [
  "PRAGMA busy_timeout = 5000",
  "PRAGMA foreign_keys = ON",
  "PRAGMA synchronous = NORMAL",
]

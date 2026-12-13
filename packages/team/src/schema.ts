/**
 * SQLite schema and forward-only migrations for `team.db`.
 *
 * Adapted from opencode-ensemble's schema (MIT): team/member/task/message
 * tables with the same core shape, consolidated into a single v1 with the
 * columns ensemble added across migrations 2–13, plus CCcode additions
 * (task descriptions/files/results, worktree base commits and preserved
 * branches, integration proposals, team events, recovery notes). v2 adds
 * the persisted lead-wake marker. SQL stays within SQLite 3.39.4.
 */

export interface Migration {
  version: number
  statements: string[]
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    statements: [
      `CREATE TABLE teams (
         id                TEXT PRIMARY KEY,
         name              TEXT NOT NULL,
         project_id        TEXT NOT NULL,
         project_directory TEXT NOT NULL,
         lead_session_id   TEXT NOT NULL,
         lead_agent        TEXT,
         status            TEXT NOT NULL DEFAULT 'created',
         checkpoint_ref    TEXT,
         recovery_note     TEXT,
         created_at        TEXT NOT NULL,
         updated_at        TEXT NOT NULL
       )`,
      `CREATE INDEX idx_teams_lead ON teams(lead_session_id)`,
      `CREATE INDEX idx_teams_status ON teams(status)`,
      `CREATE INDEX idx_teams_project ON teams(project_id, status)`,
      `CREATE UNIQUE INDEX idx_teams_active_name ON teams(project_id, name)
         WHERE status NOT IN ('archived', 'cancelled', 'completed')`,

      `CREATE TABLE team_members (
         team_id          TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
         name             TEXT NOT NULL,
         session_id       TEXT NOT NULL,
         agent            TEXT NOT NULL,
         role             TEXT NOT NULL,
         status           TEXT NOT NULL DEFAULT 'ready',
         execution_status TEXT NOT NULL DEFAULT 'idle',
         model            TEXT,
         worktree_dir     TEXT,
         worktree_branch  TEXT,
         base_commit      TEXT,
         preserved_branch TEXT,
         checkpoint_ref   TEXT,
         current_task_id  TEXT,
         recovery_note    TEXT,
         last_activity_at TEXT NOT NULL,
         last_nudged_at   TEXT,
         created_at       TEXT NOT NULL,
         updated_at       TEXT NOT NULL,
         PRIMARY KEY (team_id, name)
       )`,
      `CREATE INDEX idx_members_session ON team_members(session_id)`,
      `CREATE INDEX idx_members_team_status ON team_members(team_id, status)`,
      `CREATE INDEX idx_members_execution ON team_members(execution_status)`,

      `CREATE TABLE team_tasks (
         id              TEXT PRIMARY KEY,
         team_id         TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
         title           TEXT NOT NULL,
         description     TEXT NOT NULL DEFAULT '',
         status          TEXT NOT NULL DEFAULT 'pending',
         priority        TEXT NOT NULL DEFAULT 'medium',
         assignee        TEXT,
         depends_on      TEXT NOT NULL DEFAULT '[]',
         files           TEXT NOT NULL DEFAULT '[]',
         worktree_dir    TEXT,
         result_summary  TEXT,
         error           TEXT,
         checkpoint_ref  TEXT,
         retry_count     INTEGER NOT NULL DEFAULT 0,
         created_at      TEXT NOT NULL,
         updated_at      TEXT NOT NULL,
         completed_at    TEXT
       )`,
      `CREATE INDEX idx_tasks_team ON team_tasks(team_id)`,
      `CREATE INDEX idx_tasks_assignee ON team_tasks(assignee)`,
      `CREATE INDEX idx_tasks_team_status ON team_tasks(team_id, status)`,

      `CREATE TABLE team_messages (
         id               TEXT PRIMARY KEY,
         team_id          TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
         sender_name      TEXT NOT NULL,
         sender_session_id TEXT NOT NULL,
         recipient_name   TEXT NOT NULL,
         type             TEXT NOT NULL DEFAULT 'direct',
         task_id          TEXT,
         content          TEXT NOT NULL,
         delivered        INTEGER NOT NULL DEFAULT 0,
         read             INTEGER NOT NULL DEFAULT 0,
         wake_suppressed  INTEGER NOT NULL DEFAULT 0,
         created_at       TEXT NOT NULL,
         delivered_at     TEXT,
         read_at          TEXT
       )`,
      `CREATE INDEX idx_messages_team ON team_messages(team_id)`,
      `CREATE INDEX idx_messages_recipient ON team_messages(team_id, recipient_name)`,
      `CREATE INDEX idx_messages_undelivered ON team_messages(team_id, recipient_name, delivered) WHERE delivered = 0`,
      `CREATE INDEX idx_messages_unread ON team_messages(team_id, recipient_name, read) WHERE read = 0`,

      `CREATE TABLE integration_proposals (
         id            TEXT PRIMARY KEY,
         team_id       TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
         member_name   TEXT NOT NULL,
         branch        TEXT NOT NULL,
         base_commit   TEXT NOT NULL,
         target_branch TEXT NOT NULL,
         target_head   TEXT,
         diff_summary  TEXT NOT NULL DEFAULT '',
         status        TEXT NOT NULL DEFAULT 'proposed',
         created_at    TEXT NOT NULL,
         updated_at    TEXT NOT NULL,
         decided_at    TEXT
       )`,
      `CREATE INDEX idx_proposals_team ON integration_proposals(team_id, status)`,

      `CREATE TABLE team_events (
         id         INTEGER PRIMARY KEY AUTOINCREMENT,
         team_id    TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
         kind       TEXT NOT NULL,
         actor      TEXT NOT NULL,
         detail     TEXT NOT NULL DEFAULT '',
         created_at TEXT NOT NULL
       )`,
      `CREATE INDEX idx_events_team_time ON team_events(team_id, created_at)`,
    ],
  },
  {
    version: 2,
    statements: [
      `ALTER TABLE teams ADD COLUMN last_wake_at TEXT`,
      `CREATE INDEX idx_tasks_ready ON team_tasks(team_id, status, priority)`,
    ],
  },
]

export const LATEST_SCHEMA_VERSION = MIGRATIONS.reduce((max, m) => Math.max(max, m.version), 0)

export const CONNECTION_PRAGMAS: readonly string[] = [
  "PRAGMA busy_timeout = 5000",
  "PRAGMA foreign_keys = ON",
  "PRAGMA synchronous = NORMAL",
]

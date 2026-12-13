/**
 * SQLite schema and forward-only migrations for `verify.db` (Stage 5).
 * Same conventions as checkpoint.db/team.db: `PRAGMA user_version`,
 * one transaction per upgrade, SQL within SQLite 3.39.4.
 */

export interface Migration {
  version: number
  statements: string[]
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    statements: [
      `CREATE TABLE subjects (
         id          TEXT PRIMARY KEY,
         kind        TEXT NOT NULL,
         ref_id      TEXT NOT NULL,
         team_id     TEXT,
         title       TEXT NOT NULL DEFAULT '',
         objective   TEXT NOT NULL DEFAULT '',
         fingerprint TEXT,
         created_at  TEXT NOT NULL,
         updated_at  TEXT NOT NULL
       )`,
      `CREATE INDEX idx_subjects_kind_ref ON subjects(kind, ref_id)`,
      `CREATE INDEX idx_subjects_team ON subjects(team_id)`,

      `CREATE TABLE requirements (
         id          TEXT PRIMARY KEY,
         subject_id  TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
         description TEXT NOT NULL,
         category    TEXT NOT NULL DEFAULT 'other',
         method      TEXT NOT NULL DEFAULT 'inspection',
         mandatory   INTEGER NOT NULL DEFAULT 1,
         source      TEXT NOT NULL DEFAULT 'explicit',
         files       TEXT NOT NULL DEFAULT '[]',
         depends_on  TEXT NOT NULL DEFAULT '[]',
         status      TEXT NOT NULL DEFAULT 'pending',
         fail_count  INTEGER NOT NULL DEFAULT 0,
         created_at  TEXT NOT NULL,
         updated_at  TEXT NOT NULL
       )`,
      `CREATE INDEX idx_requirements_subject ON requirements(subject_id)`,
      `CREATE INDEX idx_requirements_status ON requirements(subject_id, status)`,

      `CREATE TABLE evidence (
         id             TEXT PRIMARY KEY,
         subject_id     TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
         requirement_id TEXT NOT NULL REFERENCES requirements(id) ON DELETE CASCADE,
         method         TEXT NOT NULL,
         operation      TEXT NOT NULL DEFAULT '',
         result         TEXT NOT NULL,
         exit_code      INTEGER,
         output_summary TEXT NOT NULL DEFAULT '',
         output_hash    TEXT NOT NULL DEFAULT '',
         session_id     TEXT,
         job_id         TEXT,
         fingerprint    TEXT,
         files          TEXT NOT NULL DEFAULT '[]',
         stale          INTEGER NOT NULL DEFAULT 0,
         created_at     TEXT NOT NULL
       )`,
      `CREATE INDEX idx_evidence_requirement ON evidence(requirement_id, created_at)`,
      `CREATE INDEX idx_evidence_subject ON evidence(subject_id, created_at)`,

      `CREATE TABLE verify_events (
         id         INTEGER PRIMARY KEY AUTOINCREMENT,
         subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
         kind       TEXT NOT NULL,
         actor      TEXT NOT NULL,
         detail     TEXT NOT NULL DEFAULT '',
         created_at TEXT NOT NULL
       )`,
      `CREATE INDEX idx_verify_events_subject ON verify_events(subject_id, created_at)`,
    ],
  },
]

export const LATEST_SCHEMA_VERSION = MIGRATIONS.reduce((max, m) => Math.max(max, m.version), 0)

export const CONNECTION_PRAGMAS: readonly string[] = [
  "PRAGMA busy_timeout = 5000",
  "PRAGMA foreign_keys = ON",
  "PRAGMA synchronous = NORMAL",
]

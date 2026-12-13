/**
 * SQLite schema for `audit.db` (Stage 6). Append-only records with a
 * SHA-256 hash chain: each row stores the previous row's hash and its own
 * hash over (prevHash + canonical record), giving tamper-evidence against
 * accidental modification and partial edits. This is not cryptographic
 * tamper-proofing against a local attacker with full filesystem control
 * (documented limitation) — a determined local attacker can rewrite the
 * whole chain; verification detects gaps/edits, not wholesale replacement
 * with a recomputed chain.
 */
export interface Migration {
  version: number
  statements: string[]
}

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    statements: [
      `CREATE TABLE audit_records (
         seq          INTEGER PRIMARY KEY AUTOINCREMENT,
         id           TEXT NOT NULL UNIQUE,
         timestamp    TEXT NOT NULL,
         category     TEXT NOT NULL,
         action       TEXT NOT NULL,
         actor        TEXT NOT NULL,
         actor_role   TEXT,
         session_id   TEXT,
         team_id      TEXT,
         target       TEXT,
         permission   TEXT,
         decision     TEXT NOT NULL DEFAULT 'info',
         result       TEXT,
         reason       TEXT,
         related_id   TEXT,
         prev_hash    TEXT NOT NULL,
         hash         TEXT NOT NULL UNIQUE
       )`,
      `CREATE INDEX idx_audit_time ON audit_records(timestamp)`,
      `CREATE INDEX idx_audit_category ON audit_records(category, timestamp)`,
      `CREATE INDEX idx_audit_session ON audit_records(session_id, timestamp)`,
      `CREATE INDEX idx_audit_team ON audit_records(team_id, timestamp)`,
      `CREATE INDEX idx_audit_actor ON audit_records(actor, timestamp)`,
      `CREATE TABLE audit_meta (
         key   TEXT PRIMARY KEY,
         value TEXT NOT NULL
       )`,
    ],
  },
]

export const LATEST_SCHEMA_VERSION = MIGRATIONS.reduce((max, m) => Math.max(max, m.version), 0)

export const CONNECTION_PRAGMAS: readonly string[] = [
  "PRAGMA busy_timeout = 5000",
  "PRAGMA foreign_keys = ON",
  "PRAGMA synchronous = NORMAL",
]

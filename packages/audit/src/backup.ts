/**
 * Consistent SQLite backups via `VACUUM INTO` (Stage 7): unlike copying a
 * live WAL database file, VACUUM INTO produces a transactionally consistent
 * snapshot. Used before schema migrations so an interrupted or failed
 * migration can recover from the last known-good schema version.
 */
import { existsSync, mkdirSync } from "node:fs"
import path from "node:path"

interface DriverLike {
  exec: (sql: string) => void
  prepare: (sql: string) => { get: (...params: ReadonlyArray<unknown>) => unknown }
  close: () => void
}

async function openDriver(dbPath: string): Promise<DriverLike> {
  try {
    const mod = (await import("node:sqlite")) as { DatabaseSync: new (path: string) => DriverLike }
    return new mod.DatabaseSync(dbPath)
  } catch {
    const mod = (await import("bun:sqlite")) as { Database: new (path: string) => DriverLike }
    return new mod.Database(dbPath)
  }
}

function quoteLiteral(value: string): string {
  return `'${value.replaceAll("'", "''")}'`
}

/**
 * Back up `dbPath` into `backupDir` as `<name>.v<fromVersion>.<timestamp>.bak`.
 * Verifies the copy with `PRAGMA integrity_check`. Throws on any failure so
 * callers (schema migrations) can fail closed instead of migrating without
 * a recovery point.
 */
export async function backupSqliteDatabase(
  dbPath: string,
  backupDir: string,
  fromVersion: number,
): Promise<string> {
  if (!existsSync(dbPath)) throw new Error(`cannot back up missing database: ${dbPath}`)
  mkdirSync(backupDir, { recursive: true, mode: 0o700 })
  const stamp = new Date().toISOString().replace(/[:.]/g, "-")
  const target = path.join(backupDir, `${path.basename(dbPath)}.v${fromVersion}.${stamp}.bak`)
  const db = await openDriver(dbPath)
  try {
    db.exec(`VACUUM INTO ${quoteLiteral(target)}`)
  } finally {
    db.close()
  }
  const check = await openDriver(target)
  try {
    const row = check.prepare("PRAGMA integrity_check").get() as { integrity_check?: string } | undefined
    if (String(row?.integrity_check ?? "unknown") !== "ok")
      throw new Error(`backup integrity check failed for ${target}`)
  } finally {
    check.close()
  }
  return target
}

/** Default backup directory for a database file: sibling `backups/` folder. */
export function defaultBackupDir(dbPath: string): string {
  return path.join(path.dirname(dbPath), "backups")
}

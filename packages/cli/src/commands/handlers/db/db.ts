import { Global } from "@opencode/util/global"
import { Effect } from "effect"
import { existsSync, readdirSync } from "node:fs"
import path from "node:path"

export interface DatabaseFile {
  name: string
  path: string
  /** Latest schema version this build supports, when known. */
  expectedVersion?: number
}

/** All CCcode-owned databases plus the core database, for backup/check. */
export function listDatabases(global: Global.Interface): DatabaseFile[] {
  const stateDir = path.join(global.state, "cccode")
  const known: DatabaseFile[] = [
    { name: "checkpoint", path: path.join(stateDir, "checkpoint.db"), expectedVersion: 3 },
    { name: "team", path: path.join(stateDir, "team.db"), expectedVersion: 2 },
    { name: "verify", path: path.join(stateDir, "verify.db"), expectedVersion: 1 },
    { name: "audit", path: path.join(stateDir, "audit.db"), expectedVersion: 1 },
  ]
  const coreFiles = existsSync(global.data)
    ? readdirSync(global.data)
        .filter((name) => /^cccode(-[a-z0-9._-]+)?\.db$/i.test(name))
        .map((name) => ({ name: `core:${name}`, path: path.join(global.data, name) }))
    : []
  return [...known, ...coreFiles]
}

interface DriverLike {
  prepare: (sql: string) => { get: (...params: ReadonlyArray<unknown>) => unknown }
  close: () => void
}

async function openReadOnly(dbPath: string): Promise<DriverLike> {
  try {
    const mod = (await import("node:sqlite")) as {
      DatabaseSync: new (path: string, options?: { readOnly?: boolean }) => DriverLike
    }
    return new mod.DatabaseSync(dbPath, { readOnly: true })
  } catch {
    const mod = (await import("bun:sqlite")) as {
      Database: new (path: string, options?: { readonly?: boolean }) => DriverLike
    }
    return new mod.Database(dbPath, { readonly: true })
  }
}

export interface DatabaseStatus {
  name: string
  path: string
  exists: boolean
  integrity?: string
  schemaVersion?: number
  expectedVersion?: number
  error?: string
}

export const checkDatabase = (database: DatabaseFile) =>
  Effect.promise(async (): Promise<DatabaseStatus> => {
    if (!existsSync(database.path))
      return { name: database.name, path: database.path, exists: false, expectedVersion: database.expectedVersion }
    let db: DriverLike | undefined
    try {
      db = await openReadOnly(database.path)
      const integrity = db.prepare("PRAGMA integrity_check").get() as { integrity_check?: string } | undefined
      const version = db.prepare("PRAGMA user_version").get() as { user_version?: number } | undefined
      return {
        name: database.name,
        path: database.path,
        exists: true,
        integrity: String(integrity?.integrity_check ?? "unknown"),
        schemaVersion: Number(version?.user_version ?? 0),
        expectedVersion: database.expectedVersion,
      }
    } catch (error) {
      return {
        name: database.name,
        path: database.path,
        exists: true,
        expectedVersion: database.expectedVersion,
        error: error instanceof Error ? error.message : String(error),
      }
    } finally {
      db?.close()
    }
  })

export { backupSqliteDatabase, defaultBackupDir } from "@cccode/audit"

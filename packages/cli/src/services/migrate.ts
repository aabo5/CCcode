import { copyFile, link, lstat, mkdir, readdir, rename, unlink } from "node:fs/promises"
import { Database, type SQLQueryBindings } from "bun:sqlite"
import { randomUUID } from "node:crypto"
import path from "node:path"
import { databaseFilename, legacySibling, legacySlug, slug } from "@opencode/util/brand"
import { OPENCODE_CHANNEL } from "../version"

/**
 * Copy-only migration from legacy OpenCode global directories into CCcode
 * directories. Originals are only ever read: existing destination files are
 * never overwritten, legacy `auth.json` credential files are skipped, and
 * symlinks are skipped rather than followed outside the tree. Each file is
 * copied to a temporary sibling and renamed into place, so an interrupted
 * run can be resumed by simply running the migration again.
 *
 * Current OpenCode builds store provider credentials as rows in the core
 * database instead of `auth.json`, so the migration also imports missing
 * `credential` rows from the legacy database into the CCcode database
 * (row-level, never overwriting an existing credential). Without this,
 * CCcode starts with no provider sign-ins and immediately exhausts
 * unauthenticated free-tier limits that OpenCode - signed in - does not hit.
 */

export type MigrationKind = "config" | "data" | "state"

export interface MigrationPair {
  readonly kind: MigrationKind
  readonly from: string
  readonly to: string
}

export interface PairResult extends MigrationPair {
  readonly copied: number
  readonly bytes: number
  readonly skippedExisting: number
  readonly skippedAuth: number
  readonly skippedSymlink: number
}

export interface MigrationResult {
  readonly pairs: readonly PairResult[]
  readonly skippedPairs: readonly { readonly kind: MigrationKind; readonly from: string; readonly reason: string }[]
  readonly errors: readonly { readonly file: string; readonly message: string }[]
  readonly copied: number
  readonly skippedExisting: number
  readonly skippedAuth: number
  readonly skippedSymlink: number
  readonly credentials: number
}

export function legacyPairs(input: {
  readonly config: string
  readonly data: string
  readonly state: string
}): {
  readonly sources: readonly MigrationPair[]
  readonly skippedPairs: MigrationResult["skippedPairs"]
} {
  const entries: readonly (readonly [MigrationKind, string])[] = [
    ["config", input.config],
    ["data", input.data],
    ["state", input.state],
  ]
  const sources: MigrationPair[] = []
  const skippedPairs: MigrationResult["skippedPairs"][number][] = []
  for (const [kind, to] of entries) {
    const from = legacySibling(to)
    if (from === undefined) {
      skippedPairs.push({
        kind,
        from: to,
        reason: "custom directory has no legacy OpenCode sibling; nothing to migrate",
      })
      continue
    }
    sources.push({ kind, from, to })
  }
  return { sources, skippedPairs }
}

const exists = async (target: string) => {
  try {
    await lstat(target)
    return true
  } catch {
    return false
  }
}

async function migratePair(pair: MigrationPair, errors: MigrationResult["errors"][number][]) {
  const result = { ...pair, copied: 0, bytes: 0, skippedExisting: 0, skippedAuth: 0, skippedSymlink: 0 }
  if (!(await exists(pair.from))) return result
  const walk = async (source: string, destination: string): Promise<void> => {
    const entries = (await readdir(source, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of entries) {
      const from = path.join(source, entry.name)
      const to = path.join(destination, entry.name)
      if (entry.isSymbolicLink()) {
        result.skippedSymlink++
        continue
      }
      if (entry.isDirectory()) {
        await mkdir(to, { recursive: true })
        await walk(from, to)
        continue
      }
      if (!entry.isFile()) continue
      if (entry.name === "auth.json") {
        result.skippedAuth++
        continue
      }
      if (await exists(to)) {
        result.skippedExisting++
        continue
      }
      const temp = path.join(destination, `.${entry.name}.migrate-${process.pid}-${randomUUID()}.tmp`)
      try {
        await mkdir(destination, { recursive: true })
        await copyFile(from, temp)
        // Land the file with link(2) semantics: it fails atomically with
        // EEXIST instead of overwriting when the destination appeared
        // after the exists check above (concurrent run), which keeps the
        // never-overwrite guarantee true rather than check-then-act.
        // Filesystems without hardlinks fall back to rename.
        try {
          await link(temp, to)
          await unlink(temp)
        } catch (cause) {
          if ((cause as NodeJS.ErrnoException).code === "EEXIST") {
            result.skippedExisting++
            await unlink(temp).catch(() => undefined)
            continue
          }
          await rename(temp, to)
        }
        const stat = await lstat(to)
        result.copied++
        result.bytes += stat.size
      } catch (cause) {
        await unlink(temp).catch(() => undefined)
        errors.push({ file: from, message: cause instanceof Error ? cause.message : String(cause) })
      }
    }
  }
  await walk(pair.from, pair.to)
  return result
}

async function importCredentials(
  pair: MigrationPair,
  channel: string,
  errors: MigrationResult["errors"][number][],
): Promise<number> {
  const destName = databaseFilename(channel)
  const legacyName = destName.startsWith(slug) ? `${legacySlug}${destName.slice(slug.length)}` : destName
  const legacyDb = path.join(pair.from, legacyName)
  const destDb = path.join(pair.to, destName)
  if (!(await exists(legacyDb)) || !(await exists(destDb))) return 0
  try {
    const legacy = new Database(legacyDb, { readonly: true })
    const dest = new Database(destDb)
    try {
      const columns = (db: Database) =>
        (db.query("PRAGMA table_info(credential)").all() as { readonly name: string }[]).map((row) => row.name)
      const shared = columns(legacy).filter((name) => columns(dest).includes(name))
      if (!shared.includes("id")) return 0
      const quoted = shared.map((name) => `"${name.replaceAll('"', '""')}"`).join(", ")
      const rows = legacy
        .query(`SELECT ${quoted} FROM credential`)
        .all() as Record<string, SQLQueryBindings | null>[]
      const found = dest.prepare("SELECT 1 FROM credential WHERE id = ?")
      const insert = dest.prepare(
        `INSERT INTO credential (${quoted}) VALUES (${shared.map(() => "?").join(", ")})`,
      )
      let imported = 0
      dest.transaction(() => {
        for (const row of rows) {
          if (found.get(row.id)) continue
          insert.run(...shared.map((name) => row[name] ?? null))
          imported++
        }
      })()
      return imported
    } finally {
      legacy.close()
      dest.close()
    }
  } catch (cause) {
    errors.push({ file: legacyDb, message: cause instanceof Error ? cause.message : String(cause) })
    return 0
  }
}

export async function migrateLegacy(input: {
  readonly config: string
  readonly data: string
  readonly state: string
  readonly channel?: string
}): Promise<MigrationResult> {
  const { sources, skippedPairs } = legacyPairs(input)
  const errors: MigrationResult["errors"][number][] = []
  const pairs: PairResult[] = []
  for (const pair of sources) pairs.push(await migratePair(pair, errors))
  const data = sources.find((pair) => pair.kind === "data")
  const credentials = data
    ? await importCredentials(data, input.channel ?? OPENCODE_CHANNEL, errors)
    : 0
  return {
    pairs,
    skippedPairs,
    errors,
    copied: pairs.reduce((sum, pair) => sum + pair.copied, 0),
    skippedExisting: pairs.reduce((sum, pair) => sum + pair.skippedExisting, 0),
    skippedAuth: pairs.reduce((sum, pair) => sum + pair.skippedAuth, 0),
    skippedSymlink: pairs.reduce((sum, pair) => sum + pair.skippedSymlink, 0),
    credentials,
  }
}

export * as MigrateLegacy from "./migrate"

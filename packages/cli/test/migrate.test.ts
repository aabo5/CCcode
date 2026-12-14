import { describe, expect, test } from "bun:test"
import { Database } from "bun:sqlite"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { legacyPairs, migrateLegacy } from "../src/services/migrate"

async function fixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), "cccode-migrate-"))
  const legacy = {
    config: path.join(root, "config", "opencode"),
    data: path.join(root, "data", "opencode"),
    state: path.join(root, "state", "opencode"),
  }
  const current = {
    config: path.join(root, "config", "cccode"),
    data: path.join(root, "data", "cccode"),
    state: path.join(root, "state", "cccode"),
  }
  await mkdir(path.join(legacy.config, "project"), { recursive: true })
  await mkdir(path.join(legacy.data, "log"), { recursive: true })
  await mkdir(legacy.state, { recursive: true })
  await mkdir(current.config, { recursive: true })
  await writeFile(path.join(legacy.config, "opencode.jsonc"), "{}\n")
  await writeFile(path.join(legacy.config, "auth.json"), '{"secret":true}\n')
  await writeFile(path.join(legacy.config, "project", "notes.txt"), "notes\n")
  await writeFile(path.join(legacy.data, "opencode-dev.db"), "db-bytes")
  await writeFile(path.join(legacy.data, "log", "opencode-dev.log"), "log\n")
  await writeFile(path.join(legacy.state, "kv.json"), "{}\n")
  return { root, legacy, current }
}

describe("legacy migration (copy-only)", () => {
  test("copies config/data/state, skips auth.json, never overwrites, leaves originals untouched", async () => {
    const { root, legacy, current } = await fixture()
    try {
      // Pre-existing CCcode file must survive untouched.
      await writeFile(path.join(current.config, "opencode.jsonc"), "already-migrated\n")

      const result = await migrateLegacy(current)

      expect(result.errors).toEqual([])
      expect(result.skippedAuth).toBe(1)
      expect(result.skippedExisting).toBeGreaterThanOrEqual(1)
      expect(await readFile(path.join(current.config, "opencode.jsonc"), "utf8")).toBe("already-migrated\n")
      expect(await readFile(path.join(current.config, "project", "notes.txt"), "utf8")).toBe("notes\n")
      expect(await readFile(path.join(current.data, "opencode-dev.db"), "utf8")).toBe("db-bytes")
      expect(await readFile(path.join(current.data, "log", "opencode-dev.log"), "utf8")).toBe("log\n")
      expect(await readFile(path.join(current.state, "kv.json"), "utf8")).toBe("{}\n")
      // auth.json was NOT copied.
      expect(await Bun.file(path.join(current.config, "auth.json")).exists()).toBe(false)
      // Originals untouched.
      expect(await readFile(path.join(legacy.config, "auth.json"), "utf8")).toContain("secret")
      expect(await readFile(path.join(legacy.data, "opencode-dev.db"), "utf8")).toBe("db-bytes")

      // Idempotent: a second run copies nothing new.
      const again = await migrateLegacy(current)
      expect(again.copied).toBe(0)
      expect(again.errors).toEqual([])
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  test("resumes after an interrupted run (partial destination plus leftover temp)", async () => {
    const { root, legacy, current } = await fixture()
    try {
      void legacy
      // Simulate interruption: one file already landed, one temp orphan remains.
      await mkdir(path.join(current.data, "log"), { recursive: true })
      await writeFile(path.join(current.data, "opencode-dev.db"), "db-bytes")
      await writeFile(path.join(current.data, ".opencode-dev.db.migrate-1-deadbeef.tmp"), "partial")

      const result = await migrateLegacy(current)

      expect(result.errors).toEqual([])
      expect(await readFile(path.join(current.data, "opencode-dev.db"), "utf8")).toBe("db-bytes")
      expect(await readFile(path.join(current.data, "log", "opencode-dev.log"), "utf8")).toBe("log\n")
      expect(await readFile(path.join(current.config, "project", "notes.txt"), "utf8")).toBe("notes\n")
      expect(result.skippedExisting).toBeGreaterThanOrEqual(1)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  test("custom directories without a legacy sibling are reported skipped", async () => {
    const custom = { config: "/tmp/custom-config", data: "/tmp/custom-data", state: "/tmp/custom-state" }
    const { sources, skippedPairs } = legacyPairs(custom)
    expect(sources).toEqual([])
    expect(skippedPairs.map((pair) => pair.kind)).toEqual(["config", "data", "state"])
    expect(skippedPairs[0]?.reason).toContain("no legacy")
  })

  test("imports legacy database credentials without overwriting existing rows", async () => {
    const { root, legacy, current } = await fixture()
    try {
      const schema =
        "CREATE TABLE credential (id TEXT PRIMARY KEY, integration_id TEXT, label TEXT, value TEXT, active INTEGER)"
      const legacyDb = new Database(path.join(legacy.data, "opencode.db"))
      legacyDb.exec(schema)
      legacyDb
        .query("INSERT INTO credential VALUES (?, ?, ?, ?, ?)")
        .run("cred_legacy", "opencode", "Personal", "legacy-value", 1)
      legacyDb
        .query("INSERT INTO credential VALUES (?, ?, ?, ?, ?)")
        .run("cred_shared", "opencode", "Shared", "legacy-shared", 1)
      legacyDb.close()

      await mkdir(current.data, { recursive: true })
      const destDb = new Database(path.join(current.data, "cccode.db"))
      destDb.exec(schema)
      destDb
        .query("INSERT INTO credential VALUES (?, ?, ?, ?, ?)")
        .run("cred_shared", "opencode", "Shared", "existing-value", 1)
      destDb.close()

      const result = await migrateLegacy({ ...current, channel: "latest" })
      expect(result.errors).toEqual([])
      expect(result.credentials).toBe(1)

      const check = new Database(path.join(current.data, "cccode.db"), { readonly: true })
      const rows = check
        .query("SELECT id, value FROM credential ORDER BY id")
        .all() as { id: string; value: string }[]
      check.close()
      expect(rows).toEqual([
        { id: "cred_legacy", value: "legacy-value" },
        { id: "cred_shared", value: "existing-value" },
      ])

      // Idempotent: a second run imports nothing new and keeps both rows.
      const again = await migrateLegacy({ ...current, channel: "latest" })
      expect(again.credentials).toBe(0)
      expect(again.errors).toEqual([])
    } finally {
      // Windows can briefly keep the just-closed sqlite files busy; retry the cleanup.
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          await rm(root, { recursive: true, force: true })
          break
        } catch {
          await Bun.sleep(100)
        }
      }
    }
  })

  test("symlinks are skipped, not followed", async () => {
    const { root, legacy, current } = await fixture()
    try {
      const target = path.join(legacy.data, "real.txt")
      await writeFile(target, "real\n")
      try {
        await symlink(target, path.join(legacy.data, "link.txt"))
      } catch {
        return // host without symlink privilege (Windows): nothing to assert here
      }
      const result = await migrateLegacy(current)
      expect(result.skippedSymlink).toBe(1)
      expect(await Bun.file(path.join(current.data, "link.txt")).exists()).toBe(false)
      expect(await readFile(path.join(current.data, "real.txt"), "utf8")).toBe("real\n")
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})

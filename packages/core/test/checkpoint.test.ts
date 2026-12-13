import { afterEach, describe, expect, test } from "bun:test"
import { DatabaseSync } from "node:sqlite"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { classifyTool, idempotencyKey } from "../src/checkpoint/classify.js"
import { planResume } from "../src/checkpoint/planner.js"
import { redactString, redactValue, summarizeForJournal } from "../src/checkpoint/redact.js"
import { LATEST_SCHEMA_VERSION, MIGRATIONS } from "../src/checkpoint/schema.js"
import { CheckpointService } from "../src/checkpoint/service.js"
import { CheckpointStore } from "../src/checkpoint/store.js"
import type { CheckpointData, SessionRef, SideEffect, ToolExecution } from "../src/checkpoint/types.js"
import { DB_SCHEMA_VERSION } from "../src/checkpoint/types.js"

const dirs: string[] = []

function tmpDB(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cccode-checkpoint-"))
  dirs.push(dir)
  return path.join(dir, "checkpoint.db")
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true })
    } catch {
      // Windows can keep a failed test's database handle momentarily;
      // the harness tmp root is cleaned regardless.
    }
  }
})

const ref = (sessionID = "ses_one"): SessionRef => ({
  sessionID,
  projectID: "proj_one",
  projectDirectory: "/workspace",
})

async function open(dbPath: string) {
  const store = await CheckpointStore.open(dbPath, { historyLimit: 3 })
  return { store, service: new CheckpointService(store, { historyLimit: 3, autosaveEvery: 2, maxInjectionChars: 20_000 }) }
}

const data = (partial: Partial<CheckpointData> = {}): CheckpointData => ({
  version: 3,
  updatedAt: "2026-01-01T00:00:00.000Z",
  task: { title: "Ship it", objective: "Do the thing", status: "in_progress" },
  summary: "halfway",
  currentPlan: ["step 1"],
  completedSteps: ["step 0"],
  nextSteps: ["step 2"],
  blockers: [],
  filesTouched: [],
  notes: [],
  ...partial,
})

describe("checkpoint schema and migrations", () => {
  test("schema versions agree and a fresh database migrates to latest", async () => {
    expect(DB_SCHEMA_VERSION).toBe(LATEST_SCHEMA_VERSION)
    expect(LATEST_SCHEMA_VERSION).toBe(3)
    const { store } = await open(tmpDB())
    expect(store.schemaVersion).toBe(3)
    expect(store.integrityCheck()).toBe("ok")
    expect(store.journalModeInUse.toLowerCase()).toContain("wal")
    store.close()
  })

  test("migration SQL respects the SQLite 3.39.4 floor", () => {
    const sql = MIGRATIONS.flatMap((migration) => migration.statements).join("\n")
    expect(sql).not.toContain("->")
    expect(sql).not.toContain("unixepoch")
    expect(sql).not.toContain("jsonb")
    expect(sql).not.toContain("string_agg")
    expect(sql).not.toContain("concat(")
  })

  test("a database stopped at v1 (interrupted upgrade) completes migration with data intact", async () => {
    const dbPath = tmpDB()
    const raw = new DatabaseSync(dbPath)
    for (const statement of MIGRATIONS[0].statements) raw.exec(statement)
    raw.exec("PRAGMA user_version = 1")
    raw
      .prepare("INSERT INTO projects (id, directory, created_at, updated_at) VALUES (?, ?, ?, ?)")
      .run("proj_one", "/workspace", "2026-01-01T00:00:00.000Z", "2026-01-01T00:00:00.000Z")
    raw
      .prepare("INSERT INTO sessions (id, project_id, created_at, updated_at) VALUES (?, ?, ?, ?)")
      .run("ses_one", "proj_one", "2026-01-01T00:00:00.000Z", "2026-01-01T00:00:00.000Z")
    raw
      .prepare(
        `INSERT INTO checkpoints (session_id, project_id, objective, status, schema_version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run("ses_one", "proj_one", "keep me", "in_progress", 3, "2026-01-01T00:00:00.000Z", "2026-01-01T00:00:00.000Z")
    raw.close()

    const { store } = await open(dbPath)
    expect(store.schemaVersion).toBe(3)
    // Stage 7: a pre-migration backup of the v1 file was taken first.
    const backups = fs.readdirSync(path.join(path.dirname(dbPath), "backups"))
    expect(backups.some((name) => name.includes("checkpoint.db.v1.") && name.endsWith(".bak"))).toBe(true)
    expect(store.loadCheckpoint("ses_one")?.data.task?.objective).toBe("keep me")
    // v3 journal tables exist and work after the interrupted upgrade.
    store.startExecution({
      id: "call_after_migration",
      sessionID: "ses_one",
      projectID: "proj_one",
      tool: "read",
      sideEffect: "read_only",
      idempotentVerified: true,
    })
    expect(store.getExecution("call_after_migration")?.tool).toBe("read")
    store.close()
  })

  test("a database newer than this build supports is refused", async () => {
    const dbPath = tmpDB()
    const raw = new DatabaseSync(dbPath)
    raw.exec("CREATE TABLE t (x)")
    raw.exec("PRAGMA user_version = 99")
    raw.close()
    await expect(CheckpointStore.open(dbPath)).rejects.toThrow(/incompatible|expects v3/)
  })

  test("a corrupt database file fails loudly instead of being silently replaced", async () => {
    const dbPath = tmpDB()
    fs.writeFileSync(dbPath, Buffer.from("this is not a sqlite database at all"))
    await expect(CheckpointStore.open(dbPath)).rejects.toThrow()
    expect(fs.readFileSync(dbPath).toString()).toContain("not a sqlite")
  })

  test("transaction rollback discards partial writes", async () => {
    const { store } = await open(tmpDB())
    expect(() =>
      store.transaction(() => {
        store.ensureSession(ref())
        throw new Error("boom")
      }),
    ).toThrow("boom")
    expect(store.getSession("ses_one")).toBeNull()
    store.close()
  })
})

describe("checkpoint service", () => {
  test("save, load, status, snapshot, restore, and clear are session-scoped", async () => {
    const { store, service } = await open(tmpDB())
    service.save(ref(), data(), { origin: "tool", snapshotName: "v1" })
    service.save(ref("ses_two"), data({ task: { title: "Other", objective: "Different", status: "blocked" } }), {
      origin: "tool",
    })

    expect(service.load(ref())?.data.task?.objective).toBe("Do the thing")
    expect(service.load(ref("ses_two"))?.data.task?.objective).toBe("Different")
    expect(service.status(ref())).toMatchObject({ exists: true, completedSteps: 1, nextSteps: 1, snapshotCount: 1 })
    expect(service.listSnapshots(ref()).map((s) => s.name)).toContain("v1")

    service.save(ref(), data({ summary: "changed", completedSteps: ["step 0", "step 1"] }), { origin: "tool" })
    const restored = service.restoreSnapshot(ref(), "v1")
    expect(restored).toMatchObject({ restored: true })
    expect(restored.undoSnapshot).toContain("pre-restore-")
    expect(service.load(ref())?.data.summary).toBe("halfway")

    const cleared = service.clear(ref())
    expect(cleared.checkpoints).toBe(1)
    expect(service.load(ref())).toBeNull()
    // The other session is untouched.
    expect(service.load(ref("ses_two"))?.data.task?.objective).toBe("Different")
    store.close()
  })

  test("an unchanged save does not move updatedAt or create a snapshot churn", async () => {
    const { store, service } = await open(tmpDB())
    service.save(ref(), data(), { origin: "tool" })
    const first = service.load(ref())
    const again = service.save(ref(), { summary: "halfway" }, { origin: "periodic" })
    expect(again.changed).toBe(false)
    expect(service.load(ref())?.updatedAt).toBe(first?.updatedAt)
    store.close()
  })

  test("state survives close and reopen (application restart)", async () => {
    const dbPath = tmpDB()
    const first = await open(dbPath)
    first.service.save(ref(), data(), { origin: "tool", snapshotName: "keep" })
    first.service.journalStart(ref(), {
      id: "call_restart",
      tool: "read",
      sideEffect: "read_only",
      idempotentVerified: true,
    })
    first.store.close()

    const second = await open(dbPath)
    expect(second.service.load(ref())?.data.task?.objective).toBe("Do the thing")
    expect(second.service.listSnapshots(ref()).map((s) => s.name)).toContain("keep")
    expect(second.store.getExecution("call_restart")?.state).toBe("intent")
    second.store.close()
  })

  test("prompt tick creates a task-start checkpoint, then autosaves on cadence", async () => {
    const { store, service } = await open(tmpDB())
    const created = service.tickPrompt(ref(), "Fix the login bug")
    expect(created.reason).toBe("created")
    expect(service.load(ref())?.data.task?.objective).toContain("Fix the login bug")

    expect(service.tickPrompt(ref(), "again").reason).toBe("below-threshold")
    expect(service.tickPrompt(ref(), "again").reason).toBe("unchanged")
    store.close()
  })

  test("compaction snapshots existing state and injects it; synthesized state is never injected", async () => {
    const { store, service } = await open(tmpDB())
    const synthesized = service.handleCompaction(ref("ses_bare"), { synthesize: true })
    expect(synthesized).toMatchObject({ synthesized: true, injection: null })

    service.save(ref(), data(), { origin: "tool" })
    const before = service.listSnapshots(ref()).length
    const outcome = service.handleCompaction(ref(), { synthesize: true })
    expect(outcome.injection).toContain("CHECKPOINT STATE")
    expect(outcome.injection).toContain("Do the thing")
    expect(service.listSnapshots(ref()).length).toBeGreaterThan(before)
    // Second identical injection is deduplicated.
    expect(service.handleCompaction(ref(), { synthesize: true }).injection).toBeNull()
    store.close()
  })
})

describe("tool-execution journal", () => {
  const execution = (partial: Partial<ToolExecution> = {}): ToolExecution => ({
    id: "call_1",
    sessionID: "ses_one",
    projectID: "proj_one",
    tool: "read",
    state: "intent",
    sideEffect: "read_only",
    idempotentVerified: true,
    approvalState: "none",
    startedAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...partial,
  })

  test("duplicate starts are prevented and terminal states are sticky", async () => {
    const { store, service } = await open(tmpDB())
    const first = service.journalStart(ref(), {
      id: "call_dup",
      tool: "read",
      sideEffect: "read_only",
      idempotentVerified: true,
      inputSummary: "{}",
    })
    const second = service.journalStart(ref(), {
      id: "call_dup",
      tool: "read",
      sideEffect: "read_only",
      idempotentVerified: true,
      inputSummary: "{}",
    })
    expect(first.created).toBe(true)
    expect(second.created).toBe(false)
    expect(store.countExecutions("ses_one")).toBe(1)

    service.journalComplete(ref(), "call_dup", { ok: true })
    const afterFail = service.journalFail(ref(), "call_dup", new Error("late failure"))
    expect(afterFail?.state).toBe("completed")
    expect(store.countExecutions("ses_one", ["completed"])).toBe(1)
    store.close()
    void execution
  })

  test("secrets are redacted from inputs, results, and errors before persistence", async () => {
    const { store, service } = await open(tmpDB())
    const canaries = ["CANARYTOKEN123456", "sk-live-CANARYKEY123456", "hunter2canary"]
    service.journalStart(ref(), {
      id: "call_secret",
      tool: "shell",
      sideEffect: "unknown",
      idempotentVerified: false,
      inputSummary: summarizeForJournal({
        command: "curl -H 'Authorization: Bearer CANARYTOKEN123456'",
        api_key: "sk-live-CANARYKEY123456",
        url: "https://user:hunter2canary@example.com/path",
      }),
      inputHash: "deadbeef",
    })
    service.journalFail(ref(), "call_secret", new Error("failed with CANARYTOKEN123456 and password=hunter2canary"))

    const row = store.getExecution("call_secret")
    const serialized = JSON.stringify(row)
    for (const canary of canaries) expect(serialized).not.toContain(canary)
    expect(row?.inputSummary).toContain("[REDACTED]")
    expect(row?.error).not.toContain("CANARYTOKEN123456")
    store.close()
  })

  test("redactor covers bearer tokens, JWTs, private keys, key=value pairs, and nested objects", () => {
    expect(redactString("Bearer abcdefgh12345678")).toBe("[REDACTED]")
    expect(redactString("token=abc123456789")).toContain("[REDACTED]")
    expect(redactString("-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----")).toBe("[REDACTED]")
    expect(redactString("eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signaturepart")).toBe("[REDACTED]")
    expect(redactString("postgres://user:s3cr3tpass@db.internal:5432/app")).not.toContain("s3cr3tpass")
    expect(redactValue({ nested: { access_token: "xyz-canary" }, keep: "value" })).toEqual({
      nested: { access_token: "[REDACTED]" },
      keep: "value",
    })
    expect(summarizeForJournal("prefix sk-ant-canarykey123456 suffix")).not.toContain("canarykey")
  })
})

describe("side-effect classification", () => {
  const cases: Array<[string, unknown, SideEffect, boolean]> = [
    ["read", { path: "x" }, "read_only", true],
    ["grep", { pattern: "x" }, "read_only", true],
    ["write", { path: "x", content: "y" }, "compensable", false],
    ["edit", { path: "x" }, "compensable", false],
    ["patch", { path: "x" }, "compensable", false],
    ["todowrite", { todos: [] }, "idempotent", true],
    ["shell", { command: "git status --short" }, "read_only", true],
    ["shell", { command: "ls -la" }, "read_only", true],
    ["shell", { command: "git push origin main" }, "unsafe", false],
    ["shell", { command: "rm -rf build" }, "unsafe", false],
    ["shell", { command: "mkdir -p dist" }, "compensable", false],
    ["shell", { command: "npm run build" }, "unknown", false],
    // A destructive pattern anywhere in a compound command stays unsafe.
    ["shell", { command: "ls && rm -rf dist" }, "unsafe", false],
    ["shell", { command: "ls && echo done" }, "unknown", false],
    ["something_custom", {}, "unknown", false],
    ["subagent", {}, "unknown", false],
  ]

  test("built-in and shell classifications match the safety table", () => {
    for (const [tool, input, sideEffect, verified] of cases) {
      const result = classifyTool(tool, undefined, input)
      expect(result.sideEffect).toBe(sideEffect)
      expect(result.idempotentVerified).toBe(verified)
    }
  })

  test("compensable calls carry an explicit strategy; idempotent keys are deterministic", () => {
    expect(classifyTool("write", undefined, {}).compensation).toContain("inspect")
    expect(classifyTool("shell", undefined, { command: "mkdir x" }).compensation).toContain("inspect")
    expect(idempotencyKey("todowrite", { a: 1 })).toBe(idempotencyKey("todowrite", { a: 1 }))
    expect(idempotencyKey("todowrite", { a: 1 })).not.toBe(idempotencyKey("todowrite", { a: 2 }))
  })

  test("an MCP idempotent hint is a claim, not verification", () => {
    const result = classifyTool("mcp_tool", { options: { codemode: { idempotent: true } } }, {})
    expect(result).toMatchObject({ sideEffect: "idempotent", idempotentVerified: false })
  })
})

describe("resume planner", () => {
  const execution = (partial: Partial<ToolExecution> = {}): ToolExecution => ({
    id: "call_1",
    sessionID: "ses_one",
    projectID: "proj_one",
    tool: "read",
    state: "intent",
    sideEffect: "read_only",
    idempotentVerified: true,
    approvalState: "none",
    startedAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...partial,
  })

  const plan = (executions: ToolExecution[], checkpoint: CheckpointData | null = data()) =>
    planResume({ ref: ref(), checkpoint, executions, now: "2026-01-01T01:00:00.000Z" })

  test("completed operations are never replayed and stay safe", () => {
    const result = plan([execution({ state: "completed", sideEffect: "unsafe", idempotentVerified: false })])
    expect(result.classification).toBe("safe")
    expect(result.actions[0]).toMatchObject({ action: "none", evidence: "completed" })
    expect(result.unresolved).toEqual([])
  })

  test("read-only and verified-idempotent uncertain calls may repeat safely", () => {
    expect(plan([execution()]).classification).toBe("safe")
    expect(plan([execution({ sideEffect: "idempotent", tool: "todowrite" })]).classification).toBe("safe")
    expect(plan([execution({ state: "failed" })]).actions[0]?.action).toBe("may_repeat")
  })

  test("unverified idempotent claims need confirmation, never blind replay", () => {
    const result = plan([execution({ sideEffect: "idempotent", idempotentVerified: false })])
    expect(result.classification).toBe("needs_confirmation")
    expect(result.actions[0]?.action).toBe("confirm_before_retry")
    expect(result.unresolved).toEqual(["call_1"])
  })

  test("compensable calls inspect first with a strategy, and block without one", () => {
    const withStrategy = plan([
      execution({ tool: "write", sideEffect: "compensable", compensation: "inspect file state" }),
    ])
    expect(withStrategy.classification).toBe("needs_confirmation")
    expect(withStrategy.actions[0]?.action).toBe("inspect_first")
    const without = plan([execution({ tool: "write", sideEffect: "compensable", idempotentVerified: false })])
    expect(without.classification).toBe("blocked")
    expect(without.actions[0]?.action).toBe("blocked")
  })

  test("unsafe and unknown uncertain calls block; approval only downgrades to confirmation", () => {
    const unsafe = execution({ tool: "shell", sideEffect: "unsafe", idempotentVerified: false })
    expect(plan([unsafe]).classification).toBe("blocked")
    expect(plan([unsafe]).actions[0]?.action).toBe("blocked")
    const unknown = execution({ tool: "mystery", sideEffect: "unknown", idempotentVerified: false, state: "interrupted" })
    expect(plan([unknown]).classification).toBe("blocked")

    const approved = plan([execution({ ...unsafe, approvalState: "approved" })])
    expect(approved.classification).toBe("needs_confirmation")
    expect(approved.actions[0]?.action).toBe("confirm_before_retry")

    const denied = plan([execution({ ...unsafe, approvalState: "denied" })])
    expect(denied.classification).toBe("blocked")
    expect(denied.actions[0]?.reason).toContain("denied")
  })

  test("a failed unsafe call blocks retry because absence of effects is unproven", () => {
    const result = plan([
      execution({ tool: "shell", sideEffect: "unsafe", idempotentVerified: false, state: "failed" }),
    ])
    expect(result.classification).toBe("blocked")
    expect(result.actions[0]).toMatchObject({ evidence: "failed", action: "blocked" })
  })

  test("missing checkpoint produces safe context with a reconstruction notice", () => {
    const result = plan([], null)
    expect(result.classification).toBe("safe")
    expect(result.contextText).toContain("No checkpoint exists")
  })

  test("planner is deterministic and its context carries objective, progress, and uncertainty", () => {
    const executions = [
      execution({ id: "call_b", tool: "shell", sideEffect: "unsafe", idempotentVerified: false, startedAt: "2026-01-01T00:02:00.000Z" }),
      execution({ id: "call_a", tool: "read", startedAt: "2026-01-01T00:01:00.000Z" }),
    ]
    const first = plan(executions)
    const second = plan([...executions].reverse())
    expect(second).toEqual(first)
    expect(first.contextText).toContain("Do the thing")
    expect(first.contextText).toContain("step 0")
    expect(first.contextText).toContain("shell")
    expect(first.unresolved).toEqual(["call_a", "call_b"])
  })
})

describe("crash recovery through the service", () => {
  test("crash before result persistence: boot scan interrupts, blocks unsafe, approval downgrades", async () => {
    const dbPath = tmpDB()
    const crashed = await open(dbPath)
    crashed.service.save(ref(), data(), { origin: "tool" })
    crashed.service.journalStart(ref(), {
      id: "call_push",
      tool: "shell",
      sideEffect: "unsafe",
      idempotentVerified: false,
      inputSummary: summarizeForJournal({ command: "git push" }),
    })
    // Simulate process death: close without settling the execution.
    crashed.store.close()

    const restarted = await open(dbPath)
    const scan = restarted.service.bootScan("proj_one")
    expect(scan).toMatchObject({ sessions: 1, interrupted: 1, blocked: 1 })
    expect(restarted.store.getExecution("call_push")?.state).toBe("interrupted")

    const plan = restarted.service.getResumePlan(ref())
    expect(plan?.classification).toBe("blocked")
    expect(plan?.contextText).toContain("must not be replayed")

    const approved = restarted.service.decideExecution(ref(), "call_push", "approved")
    expect(approved.classification).toBe("needs_confirmation")
    restarted.store.close()
  })

  test("interruption handling is idempotent and notes the boundary once", async () => {
    const { store, service } = await open(tmpDB())
    service.save(ref(), data(), { origin: "tool" })
    service.journalStart(ref(), {
      id: "call_edit",
      tool: "edit",
      sideEffect: "compensable",
      idempotentVerified: false,
      compensation: "inspect file state",
    })
    service.handleInterruption(ref())
    service.handleInterruption(ref())
    const stored = service.load(ref())
    expect(stored?.data.notes?.filter((note) => note.includes("interrupted"))).toHaveLength(1)
    expect(store.getExecution("call_edit")?.state).toBe("interrupted")
    store.close()
  })

  test("compaction injection surfaces uncertain operations so they cannot be erased", async () => {
    const { store, service } = await open(tmpDB())
    service.save(ref(), data(), { origin: "tool" })
    service.journalStart(ref(), {
      id: "call_risky",
      tool: "shell",
      sideEffect: "unsafe",
      idempotentVerified: false,
    })
    const outcome = service.handleCompaction(ref(), { synthesize: true })
    expect(outcome.injection).toContain("call_risky")
    expect(outcome.injection).toContain("Uncertain operations")
    store.close()
  })
})

describe("retention purge (Stage 6)", () => {
  test("only terminal executions are purge candidates and deletion revalidates state", async () => {
    const { store, service } = await open(tmpDB())
    service.journalStart(ref(), { id: "call_old_done", tool: "read", sideEffect: "read_only", idempotentVerified: true })
    service.journalComplete(ref(), "call_old_done", { ok: true })
    service.journalStart(ref(), { id: "call_open", tool: "shell", sideEffect: "unsafe", idempotentVerified: false })
    const future = new Date(Date.now() + 86_400_000).toISOString()
    expect(store.listPurgeCandidates(future).map((c) => c.id)).toEqual(["call_old_done"])
    expect(store.purgeExecutions(["call_old_done", "call_open"])).toBe(1)
    expect(store.getExecution("call_old_done")).toBeNull()
    expect(store.getExecution("call_open")).not.toBeNull()
    store.close()
  })
})

describe("concurrent access", () => {
  test("two connections interleave saves and ticks without losing fields", async () => {
    const dbPath = tmpDB()
    const a = await open(dbPath)
    const b = await open(dbPath)

    await Promise.all([
      Promise.resolve().then(() => a.service.save(ref(), { summary: "from a" }, { origin: "tool" })),
      Promise.resolve().then(() => b.service.save(ref(), { notes: ["from b"] }, { origin: "tool" })),
      Promise.resolve().then(() => a.service.tickPrompt(ref(), "first prompt")),
      Promise.resolve().then(() => b.service.save(ref("ses_two"), data(), { origin: "tool" })),
    ])

    const loaded = a.service.load(ref())
    expect(loaded?.data.summary).toBe("from a")
    expect(loaded?.data.notes).toContain("from b")
    expect(a.service.load(ref("ses_two"))?.data.task?.objective).toBe("Do the thing")
    expect(a.store.integrityCheck()).toBe("ok")
    expect(a.store.foreignKeyCheck()).toBe(0)
    a.store.close()
    b.store.close()
  })

  test("separate processes can write the same database sequentially", async () => {
    const dbPath = tmpDB()
    const scriptPath = path.join(path.dirname(dbPath), "writer.ts")
    const storeModule = path.join(process.cwd(), "..", "core", "src", "checkpoint", "store.ts")
    fs.writeFileSync(
      scriptPath,
      [
        `import { CheckpointStore } from ${JSON.stringify(storeModule)}`,
        `const [dbPath, sessionID] = process.argv.slice(2)`,
        `const store = await CheckpointStore.open(dbPath)`,
        `store.ensureSession({ sessionID, projectID: "proj_proc", projectDirectory: "/workspace" })`,
        `store.saveCheckpoint({ sessionID, projectID: "proj_proc", synthesized: false, data: { version: 3, updatedAt: new Date().toISOString(), task: { objective: sessionID, status: "in_progress" }, currentPlan: [], completedSteps: [], nextSteps: [], blockers: [], filesTouched: [], notes: [] } })`,
        `store.close()`,
      ].join("\n"),
    )
    for (const sessionID of ["ses_proc_a", "ses_proc_b"]) {
      const proc = Bun.spawn([process.execPath, scriptPath, dbPath, sessionID], {
        stdout: "pipe",
        stderr: "pipe",
      })
      const code = await proc.exited
      expect(code).toBe(0)
    }
    const { store } = await open(dbPath)
    expect(store.loadCheckpoint("ses_proc_a")?.data.task?.objective).toBe("ses_proc_a")
    expect(store.loadCheckpoint("ses_proc_b")?.data.task?.objective).toBe("ses_proc_b")
    expect(store.integrityCheck()).toBe("ok")
    store.close()
  }, 60_000)
})

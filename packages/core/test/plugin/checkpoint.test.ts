import { afterEach, describe, expect, test } from "bun:test"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { Agent } from "@opencode/core/agent"
import { Global } from "@opencode/util/global"
import { CheckpointStore } from "@opencode/core/checkpoint/store"
import { Permission } from "@opencode/core/permission"
import { CheckpointPlugin } from "@opencode/core/plugin/checkpoint"
import { Tool } from "@opencode/schema/tool"
import { Effect, Layer, Stream } from "effect"
import { host } from "./host"

const dirs: string[] = []
const savedEnv: Record<string, string | undefined> = {}

function tmpState(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cccode-checkpoint-plugin-"))
  dirs.push(dir)
  return dir
}

afterEach(() => {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  for (const dir of dirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true })
    } catch {
      /* Windows handle teardown lag; harness tmp root handles cleanup */
    }
  }
})

type AnyTool = {
  name: string
  execute: (input: never, context: never) => Effect.Effect<{ content?: unknown }, unknown>
}

interface Rig {
  tools: Map<string, AnyTool>
  toolHooks: Map<string, (event: never) => Effect.Effect<void>>
  sessionHooks: Map<string, (event: never) => Effect.Effect<void>>
  synthetics: Array<{ text: string; description?: string; metadata?: Record<string, unknown> }>
  permissions: string[]
  run: <A, E>(effect: Effect.Effect<A, E>) => Promise<A>
}

async function rig(): Promise<Rig> {
  const root = tmpState()
  const dbPath = path.join(root, "state", "cccode", "checkpoint.db")
  savedEnv.CCCODE_CHECKPOINT_DB = process.env.CCCODE_CHECKPOINT_DB
  process.env.CCCODE_CHECKPOINT_DB = dbPath

  const tools = new Map<string, AnyTool>()
  const toolHooks = new Map<string, (event: never) => Effect.Effect<void>>()
  const sessionHooks = new Map<string, (event: never) => Effect.Effect<void>>()
  const synthetics: Rig["synthetics"] = []
  const permissions: string[] = []

  const permissionLayer = Layer.succeed(
    Permission.Service,
    Permission.Service.of({
      close: Effect.void,
      ask: (input) => Effect.succeed({ id: input.id ?? Permission.ID.create(), effect: "ask" as const }),
      assert: (input) =>
        Effect.sync(() => {
          permissions.push(input.action)
        }),
      assertNotDenied: () => Effect.void,
      allows: () => Effect.succeed(false),
      reply: () => Effect.void,
      get: () => Effect.succeed(undefined),
      forSession: () => Effect.succeed([]),
      list: () => Effect.succeed([]),
      nested: () => Effect.void,
    }),
  )
  const globalLayer = Global.layerWith({
    home: root,
    data: path.join(root, "data"),
    cache: path.join(root, "cache"),
    config: path.join(root, "config"),
    state: path.join(root, "state"),
    tmp: path.join(root, "tmp"),
    bin: path.join(root, "cache", "bin"),
    log: path.join(root, "data", "log"),
    repos: path.join(root, "data", "repos"),
  })

  const ctx = host({
    tool: {
      transform: (callback) =>
        Effect.sync(() => {
          callback({
            list: () => [...tools.values()].map((tool) => ({ ...tool, id: tool.name })),
            get: (id: string) => {
              const tool = tools.get(id)
              return tool ? { ...tool, id: tool.name } : undefined
            },
            namespace: () => {},
            add: (tool: AnyTool) => tools.set(tool.name, tool),
            update: () => {},
            remove: () => {},
          } as never)
          return { dispose: Effect.void }
        }),
      reload: () => Effect.void,
      list: () => Effect.succeed([...tools.values()].map((tool) => ({ ...tool, id: tool.name })) as never),
      hook: ((name: string, callback: (event: never) => Effect.Effect<void>) =>
        Effect.sync(() => {
          toolHooks.set(name, callback)
        })) as never,
    },
    session: {
      hook: ((name: string, callback: (event: never) => Effect.Effect<void>) =>
        Effect.sync(() => {
          sessionHooks.set(name, callback)
        })) as never,
      get: (input: { sessionID: string }) =>
        Effect.succeed({
          id: input.sessionID,
          projectID: "proj_test",
          title: "Test session",
        } as never),
      synthetic: (input: { text: string; description?: string; metadata?: Record<string, unknown> }) =>
        Effect.sync(() => {
          synthetics.push(input)
          return undefined as never
        }),
    },
    event: {
      subscribe: () => Stream.empty,
    },
  })

  const layers = Layer.mergeAll(permissionLayer, globalLayer)
  const run = <A, E>(effect: Effect.Effect<A, E>, scoped = false) =>
    Effect.runPromise(
      (scoped ? Effect.scoped(effect) : effect).pipe(Effect.provide(layers)) as Effect.Effect<A, never>,
    )

  // The plugin registers hooks/tools inside a scoped effect; keep that
  // scope open on a forked fiber until the test file finishes so its
  // store-close finalizer does not run between registration and tool calls.
  let signalRegistered: () => void = () => {}
  const registered = new Promise<void>((resolve) => {
    signalRegistered = resolve
  })
  const setup = Effect.scoped(
    Effect.gen(function* () {
      yield* CheckpointPlugin.Plugin.effect(ctx)
      signalRegistered()
      yield* Effect.never
    }).pipe(Effect.provide(layers)),
  )
  const setupFiber = Effect.runFork(setup)
  await registered

  return {
    tools,
    toolHooks,
    sessionHooks,
    synthetics,
    permissions,
    run: async (effect) => {
      const value = await run(effect as Effect.Effect<unknown, unknown>)
      void setupFiber
      return value as never
    },
  }
}

const context = (sessionID = "ses_plugin") =>
  ({
    sessionID,
    agent: Agent.ID.make("build"),
    messageID: "msg_test",
    id: Tool.CallID.make("call_plugin_1"),
    progress: () => Effect.void,
    tool: { call: () => Effect.die("unused") },
  }) as never

async function callTool(rigged: Rig, name: string, input: unknown, ctx: unknown = context()) {
  const tool = rigged.tools.get(name)
  if (!tool) throw new Error(`tool ${name} not registered`)
  const result = await rigged.run(tool.execute(input as never, ctx as never))
  return JSON.parse(String((result as { content?: unknown }).content ?? "{}")) as Record<string, unknown>
}

describe("checkpoint plugin", () => {
  test("registers the checkpoint tools and records checkpoint.* permissions", async () => {
    const rigged = await rig()
    expect([...rigged.tools.keys()].sort()).toEqual(
      [
        "checkpoint_clear",
        "checkpoint_history",
        "checkpoint_list",
        "checkpoint_load",
        "checkpoint_load_snapshot",
        "checkpoint_migrate",
        "checkpoint_purge",
        "checkpoint_resume",
        "checkpoint_restore_snapshot",
        "checkpoint_save",
        "checkpoint_status",
      ].sort(),
    )

    const saved = await callTool(rigged, "checkpoint_save", {
      title: "Plugin task",
      objective: "Verify the wiring",
      status: "in_progress",
      completedSteps: ["setup"],
      nextSteps: ["verify"],
    })
    expect((saved.task as Record<string, unknown>).objective).toBe("Verify the wiring")
    expect(rigged.permissions).toContain("checkpoint.write")

    const status = await callTool(rigged, "checkpoint_status", {})
    expect(status).toMatchObject({ exists: true, title: "Plugin task", completedSteps: 1 })

    const loaded = await callTool(rigged, "checkpoint_load", {})
    expect(loaded.summary).toBeUndefined()
    expect((loaded.task as Record<string, unknown>).objective).toBe("Verify the wiring")
  })

  test("journals tool intent and completion, and snapshots before risky tools", async () => {
    const rigged = await rig()
    await callTool(rigged, "checkpoint_save", { objective: "journal test", status: "in_progress" })

    const before = rigged.toolHooks.get("execute.before")
    const after = rigged.toolHooks.get("execute.after")
    if (!before || !after) throw new Error("journal hooks not registered")

    await rigged.run(
      before({
        tool: "shell",
        codemode: false,
        sessionID: "ses_plugin",
        agent: "build",
        messageID: "msg_1",
        id: "call_shell_push",
        input: { command: "git push origin main" },
      } as never),
    )
    await rigged.run(
      after({
        tool: "read",
        codemode: false,
        sessionID: "ses_plugin",
        agent: "build",
        messageID: "msg_1",
        id: "call_read_1",
        input: { path: "README.md" },
        status: "completed",
        result: { content: "hello" },
      } as never),
    )
    // No after-hook for the shell call: it stays intent-only (uncertain).

    const dbPath = process.env.CCCODE_CHECKPOINT_DB!
    const store = await CheckpointStore.open(dbPath)
    const push = store.getExecution("call_shell_push")
    expect(push).toMatchObject({ tool: "shell", sideEffect: "unsafe", state: "intent" })
    expect(store.getExecution("call_read_1")).toBeNull() // after-hook without before-hook settles nothing
    const snapshots = store.listSnapshots("ses_plugin")
    expect(snapshots.some((snapshot) => snapshot.kind === "pre-risk")).toBe(true)
    store.close()

    const history = await callTool(rigged, "checkpoint_history", { limit: 10 })
    const executions = history.executions as Array<Record<string, unknown>>
    expect(executions.some((e) => e.id === "call_shell_push" && e.sideEffect === "unsafe")).toBe(true)
  })

  test("prompt hook creates a task-start checkpoint; resume injects context and asserts permission", async () => {
    const rigged = await rig()
    const prompt = rigged.sessionHooks.get("prompt")
    if (!prompt) throw new Error("prompt hook not registered")
    await rigged.run(
      prompt({ sessionID: "ses_start", prompt: { text: "Fix the flaky test" } } as never),
    )

    const statusBefore = await callTool(rigged, "checkpoint_status", {}, context("ses_start"))
    expect(statusBefore.exists).toBe(true)

    const resumed = await callTool(rigged, "checkpoint_resume", {}, context("ses_start"))
    expect(resumed.classification).toBe("safe")
    expect(rigged.permissions).toContain("checkpoint.resume")
    expect(rigged.synthetics).toHaveLength(1)
    expect(rigged.synthetics[0].text).toContain("Checkpoint recovery context")
    expect(rigged.synthetics[0].description).toContain("safe")
  })

  test("compaction hook snapshots and injects checkpoint state into system parts", async () => {
    const rigged = await rig()
    await callTool(rigged, "checkpoint_save", { objective: "compaction test", status: "in_progress" })
    const compaction = rigged.sessionHooks.get("compaction")
    if (!compaction) throw new Error("compaction hook not registered")

    const system: Array<{ type: string; text: string }> = []
    await rigged.run(
      compaction({ sessionID: "ses_plugin", system, messages: [], agent: "build", model: {}, options: {} } as never),
    )
    expect(system.some((part) => part.text.includes("CHECKPOINT STATE"))).toBe(true)
    expect(system.some((part) => part.text.includes("compaction test"))).toBe(true)
  })

  test("diagnostics tool reports storage without touching the core database", async () => {
    const rigged = await rig()
    const diagnostics = await callTool(rigged, "checkpoint_migrate", {})
    expect(diagnostics).toMatchObject({ schemaVersion: 3, integrity: "ok" })
    expect(String(diagnostics.databasePath)).toContain("checkpoint.db")
    expect(rigged.permissions).toContain("checkpoint.migrate")
  })
})

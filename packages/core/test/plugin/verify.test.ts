import { afterEach, describe, expect, test } from "bun:test"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { Global } from "@opencode/util/global"
import { Permission } from "@opencode/core/permission"
import { VerifyPlugin } from "@opencode/core/plugin/verify"
import { Tool } from "@opencode/schema/tool"
import { Effect, Layer } from "effect"
import { host } from "./host"

const dirs: string[] = []
const savedEnv: Record<string, string | undefined> = {}

function tmp(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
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
      /* Windows handle lag */
    }
  }
})

type AnyTool = {
  name: string
  execute: (input: never, context: never) => Effect.Effect<{ content?: unknown }, never>
}

interface Rig {
  tools: Map<string, AnyTool>
  prompts: Array<{ sessionID: string; text: string }>
  created: Array<Record<string, unknown>>
  permissions: string[]
  run: <A, E>(effect: Effect.Effect<A, E>) => Promise<A>
  root: string
}

async function rig(options: { denyActions?: readonly string[] } = {}): Promise<Rig> {
  const root = tmp("cccode-verify-plugin-")
  const dbPath = path.join(root, "state", "cccode", "verify.db")
  savedEnv.CCCODE_VERIFY_DB = process.env.CCCODE_VERIFY_DB
  process.env.CCCODE_VERIFY_DB = dbPath

  const tools = new Map<string, AnyTool>()
  const prompts: Rig["prompts"] = []
  const created: Array<Record<string, unknown>> = []
  const permissions: string[] = []
  let seq = 0

  const permissionLayer = Layer.succeed(
    Permission.Service,
    Permission.Service.of({
      close: Effect.void,
      ask: (input) => Effect.succeed({ id: input.id ?? Permission.ID.create(), effect: "ask" as const }),
      assert: (input) =>
        options.denyActions?.includes(input.action)
          ? Effect.fail(new Error(`denied:${input.action}`))
          : Effect.sync(() => {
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
  const layers = Layer.mergeAll(permissionLayer, globalLayer)

  const ctx = host({
    location: {
      directory: root,
      project: { id: "proj_test", directory: root, canonical: root },
    } as never,
    tool: {
      transform: (callback) =>
        Effect.sync(() => {
          callback({
            list: () => [...tools.values()].map((t) => ({ ...t, id: t.name })),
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
      list: () => Effect.succeed([...tools.values()].map((t) => ({ ...t, id: t.name })) as never),
      hook: (() => Effect.sync(() => ({ dispose: Effect.void }))) as never,
    },
    session: {
      hook: (() => Effect.sync(() => ({ dispose: Effect.void }))) as never,
      get: (input: { sessionID: string }) => Effect.succeed({ id: input.sessionID, projectID: "proj_test" } as never),
      create: (input?: Record<string, unknown>) =>
        Effect.sync(() => {
          seq++
          const id = `ses_reviewer_${seq}`
          created.push({ ...(input ?? {}), id })
          return { id } as never
        }),
      prompt: (input: { sessionID: string; text: string }) =>
        Effect.sync(() => {
          prompts.push({ sessionID: String(input.sessionID), text: input.text })
          return undefined as never
        }),
      synthetic: () => Effect.succeed(undefined as never),
    },
  })

  let signalRegistered: () => void = () => {}
  const registered = new Promise<void>((resolve) => {
    signalRegistered = resolve
  })
  const setup = Effect.scoped(
    Effect.gen(function* () {
      yield* VerifyPlugin.Plugin.effect(ctx)
      signalRegistered()
      yield* Effect.never
    }).pipe(Effect.provide(layers)),
  )
  Effect.runFork(setup)
  await registered

  const run = async <A, E>(effect: Effect.Effect<A, E>): Promise<A> =>
    Effect.runPromise(effect.pipe(Effect.provide(layers)) as Effect.Effect<A, never>)

  return { tools, prompts, created, permissions, run, root }
}

const context = (sessionID = "ses_lead") =>
  ({
    sessionID,
    agent: "build",
    messageID: "msg_test",
    id: Tool.CallID.make(`call_${sessionID}`),
    progress: () => Effect.void,
    tool: { call: () => Effect.die("unused") },
  }) as never

async function callTool(rigged: Rig, name: string, input: unknown, ctx: unknown = context()) {
  const tool = rigged.tools.get(name)
  if (!tool) throw new Error(`tool ${name} not registered`)
  const result = await rigged.run(tool.execute(input as never, ctx as never))
  return JSON.parse(String((result as { content?: unknown }).content ?? "{}")) as Record<string, unknown>
}

describe("verify plugin", () => {
  test("registers tools and gates completion on executed evidence", async () => {
    const rigged = await rig()
    expect([...rigged.tools.keys()].sort()).toEqual(
      ["verify_add_requirement", "verify_gate", "verify_record", "verify_review", "verify_run", "verify_start", "verify_status"].sort(),
    )

    const started = await callTool(rigged, "verify_start", {
      kind: "standalone",
      refID: "task-1",
      objective: "Add login endpoint",
      requirements: [
        { description: "Login returns 200", method: "api", mandatory: true },
        { description: "Smoke check passes", method: "test", mandatory: true },
      ],
    })
    const subject = started.subject as Record<string, unknown>
    const subjectID = String(subject.id)
    const reqs = started.requirements as Array<Record<string, unknown>>
    expect(reqs.length).toBe(2)

    const before = (await callTool(rigged, "verify_gate", { subjectID })) as Record<string, unknown>
    expect(before.outcome).toBe("incomplete")

    const run1 = await callTool(rigged, "verify_run", {
      subjectID,
      requirementID: reqs[0]?.id,
      command: `bun -e "console.log('CANARYTOKEN123456 ok')"`,
      method: "api",
    })
    expect((run1.evidence as Record<string, unknown>).result).toBe("pass")
    expect(String((run1.evidence as Record<string, unknown>).outputSummary)).not.toContain("CANARYTOKEN123456")
    expect(rigged.permissions).toContain("verify.run")

    const run2 = await callTool(rigged, "verify_run", {
      subjectID,
      requirementID: reqs[1]?.id,
      command: `bun -e "process.exit(3)"`,
      method: "test",
    })
    expect((run2.evidence as Record<string, unknown>).result).toBe("fail")
    const failed = (await callTool(rigged, "verify_gate", { subjectID })) as Record<string, unknown>
    expect(failed.outcome).toBe("verification_failed")

    await callTool(rigged, "verify_run", {
      subjectID,
      requirementID: reqs[1]?.id,
      command: `bun -e "console.log('fixed')"`,
      method: "test",
    })
    const done = (await callTool(rigged, "verify_gate", { subjectID })) as Record<string, unknown>
    expect(done.outcome).toBe("verified_complete")
  })

  test("manual evidence requires approval; reviewer sessions are independent and read-only", async () => {
    const rigged = await rig()
    const started = await callTool(rigged, "verify_start", {
      kind: "standalone",
      refID: "task-2",
      objective: "Polish the dialog",
      requirements: [{ description: "Dialog looks right", method: "manual", mandatory: true }],
    })
    const subjectID = String((started.subject as Record<string, unknown>).id)
    const reqID = String((started.requirements as Array<Record<string, unknown>>)[0]?.id)

    await callTool(rigged, "verify_record", {
      subjectID,
      requirementID: reqID,
      method: "manual",
      result: "pass",
      summary: "looked right to the implementer",
    })
    const gate = (await callTool(rigged, "verify_gate", { subjectID })) as Record<string, unknown>
    expect(gate.outcome).toBe("requires_manual_approval")

    // Implementer cannot self-certify agent_review evidence.
    await expect(
      callTool(rigged, "verify_record", {
        subjectID,
        requirementID: reqID,
        method: "agent_review",
        result: "pass",
        summary: "self review",
      }),
    ).rejects.toThrow(/reviewer session/)

    const review = await callTool(rigged, "verify_review", { subjectID })
    const reviewerSession = String(review.reviewerSessionID)
    expect(reviewerSession).toMatch(/^ses_reviewer_/)
    const createInput = rigged.created.at(-1) as Record<string, unknown>
    expect(createInput.agent).toBe("explore")
    expect(createInput.permissions).toContainEqual({ action: "edit", resource: "*", effect: "deny" })
    expect(createInput.permissions).toContainEqual({ action: "verify.run", resource: "*", effect: "allow" })
    const prompt = rigged.prompts.find((p) => p.sessionID === reviewerSession)
    expect(prompt?.text).toContain("Dialog looks right")
    expect(prompt?.text).toContain("verify_record")

    await callTool(
      rigged,
      "verify_record",
      { subjectID, requirementID: reqID, method: "agent_review", result: "pass", summary: "inspected dialog code; matches requirement" },
      context(reviewerSession),
    )
    const status = (await callTool(rigged, "verify_status", { subjectID })) as Record<string, unknown>
    const reqs = status.requirements as Array<Record<string, unknown>>
    expect(reqs[0]?.status).toBe("passed")
  })

  test("denied verify.run permission executes nothing and records no evidence", async () => {
    const rigged = await rig({ denyActions: ["verify.run"] })
    const started = await callTool(rigged, "verify_start", {
      kind: "standalone",
      refID: "task-denied",
      objective: "Guarded check",
      requirements: [{ description: "Check passes", method: "test", mandatory: true }],
    })
    const subjectID = String((started.subject as Record<string, unknown>).id)
    const reqID = String((started.requirements as Array<Record<string, unknown>>)[0]?.id)
    await expect(
      callTool(rigged, "verify_run", { subjectID, requirementID: reqID, command: `bun -e "console.log('should not run')"` }),
    ).rejects.toThrow(/denied:verify\.run/)
    const status = (await callTool(rigged, "verify_status", { subjectID })) as Record<string, unknown>
    const reqs = status.requirements as Array<Record<string, unknown>>
    expect(reqs[0]?.evidence).toEqual([])
    expect(reqs[0]?.status).toBe("pending")
  })
})

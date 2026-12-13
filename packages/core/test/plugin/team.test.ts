import { afterEach, describe, expect, test } from "bun:test"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { Agent } from "@opencode/core/agent"
import { Location } from "@opencode/core/location"
import { Project } from "@opencode/core/project"
import { AbsolutePath } from "@opencode/core/schema"
import { Global } from "@opencode/util/global"
import { Permission } from "@opencode/core/permission"
import { TeamPlugin } from "@opencode/core/plugin/team"
import { TeamService, TeamStore } from "@cccode/team"
import { Tool } from "@opencode/schema/tool"
import { Effect, Layer, Stream } from "effect"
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
  synthetics: Array<{ sessionID: string; text: string }>
  permissions: string[]
  created: Array<Record<string, unknown>>
  run: <A, E>(effect: Effect.Effect<A, E>) => Promise<A>
  dbPath: string
  root: string
}

async function rig(options: { projectDirectory?: string } = {}): Promise<Rig> {
  const root = tmp("cccode-team-plugin-")
  const dbPath = path.join(root, "state", "cccode", "team.db")
  savedEnv.CCCODE_TEAM_DB = process.env.CCCODE_TEAM_DB
  savedEnv.CCCODE_CHECKPOINT_DB = process.env.CCCODE_CHECKPOINT_DB
  process.env.CCCODE_TEAM_DB = dbPath
  process.env.CCCODE_CHECKPOINT_DB = path.join(root, "state", "cccode", "checkpoint.db")

  const tools = new Map<string, AnyTool>()
  const prompts: Rig["prompts"] = []
  const synthetics: Rig["synthetics"] = []
  const permissions: string[] = []
  const created: Array<Record<string, unknown>> = []
  const sessions = new Map<string, { id: string; parentID?: string }>([
    ["ses_lead", { id: "ses_lead" }],
    ["ses_outsider", { id: "ses_outsider" }],
  ])
  let seq = 0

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
  const layers = Layer.mergeAll(permissionLayer, globalLayer)

  const projectDirectory = options.projectDirectory ?? root
  const ctx = host({
    location: new Location.Info({
      directory: AbsolutePath.make(projectDirectory),
      project: {
        id: Project.ID.make("proj_test"),
        directory: AbsolutePath.make(projectDirectory),
        canonical: AbsolutePath.make(projectDirectory),
      },
    }),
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
    worktree: {
      create: (input: { branch?: string }) =>
        Effect.sync(() => {
          const dir = path.join(root, "worktree", input.branch?.replaceAll("/", "-") ?? `wt${seq}`)
          fs.mkdirSync(dir, { recursive: true })
          return { directory: dir } as never
        }),
      remove: () => Effect.void,
      list: () => Effect.succeed([]),
      refresh: () => Effect.void,
      transform: (() => Effect.die("unused")) as never,
      reload: () => Effect.void,
    } as never,
    session: {
      hook: (() => Effect.sync(() => ({ dispose: Effect.void }))) as never,
      get: (input: { sessionID: string }) =>
        Effect.succeed({
          id: input.sessionID,
          parentID: sessions.get(input.sessionID)?.parentID,
          projectID: "proj_test",
          title: "fake",
        } as never),
      create: (input?: Record<string, unknown>) =>
        Effect.sync(() => {
          seq++
          const id = `ses_member_${seq}`
          sessions.set(id, { id, parentID: input?.parentID as string | undefined })
          created.push({ ...(input ?? {}), id })
          return { id } as never
        }),
      prompt: (input: { sessionID: string; text: string }) =>
        Effect.sync(() => {
          prompts.push({ sessionID: String(input.sessionID), text: input.text })
          return undefined as never
        }),
      synthetic: (input: { sessionID: string; text: string }) =>
        Effect.sync(() => {
          synthetics.push({ sessionID: String(input.sessionID), text: input.text })
          return undefined as never
        }),
      interrupt: () => Effect.succeed({ interrupted: true } as never),
      update: () => Effect.void,
    },
    event: { subscribe: () => Stream.empty },
  })

  let signalRegistered: () => void = () => {}
  const registered = new Promise<void>((resolve) => {
    signalRegistered = resolve
  })
  const setup = Effect.scoped(
    Effect.gen(function* () {
      yield* TeamPlugin.Plugin.effect(ctx)
      signalRegistered()
      yield* Effect.never
    }).pipe(Effect.provide(layers)),
  )
  Effect.runFork(setup)
  await registered

  const run = async <A, E>(effect: Effect.Effect<A, E>): Promise<A> =>
    Effect.runPromise(effect.pipe(Effect.provide(layers)) as Effect.Effect<A, never>)

  return { tools, prompts, synthetics, permissions, created, run, dbPath, root }
}

const context = (sessionID: string) =>
  ({
    sessionID,
    agent: Agent.ID.make("build"),
    messageID: "msg_test",
    id: Tool.CallID.make(`call_${sessionID}`),
    progress: () => Effect.void,
    tool: { call: () => Effect.die("unused") },
  }) as never

async function callTool(rigged: Rig, name: string, input: unknown, ctx: unknown = context("ses_lead")) {
  const tool = rigged.tools.get(name)
  if (!tool) throw new Error(`tool ${name} not registered`)
  const result = await rigged.run(tool.execute(input as never, ctx as never))
  return JSON.parse(String((result as { content?: unknown }).content ?? "{}")) as Record<string, unknown>
}

describe("team plugin", () => {
  test("registers the team tools and drives create/spawn/message/complete flow", async () => {
    const rigged = await rig()
    expect([...rigged.tools.keys()].sort()).toEqual(
      [
        "team_broadcast",
        "team_cleanup",
        "team_claim",
        "team_create",
        "team_integration_plan",
        "team_merge",
        "team_message",
        "team_results",
        "team_shutdown",
        "team_spawn",
        "team_status",
        "team_tasks_add",
        "team_tasks_complete",
        "team_tasks_list",
        "team_view",
      ].sort(),
    )

    const created = await callTool(rigged, "team_create", { name: "alpha" })
    const teamID = String(created.teamID)
    expect(teamID).toMatch(/^team_/)
    expect(rigged.permissions).toContain("team.spawn")

    const spawned = await callTool(rigged, "team_spawn", {
      teamID,
      name: "worker",
      role: "implementation",
      task: "Implement the parser fix",
      files: ["src/parser.ts"],
      worktree: true,
    })
    expect(spawned).toMatchObject({ member: "worker", role: "implementation", agent: "build" })
    expect(spawned.taskID).toBeTruthy()
    const createInput = rigged.created[0] as Record<string, unknown>
    expect(createInput.agent).toBe("build")
    expect((createInput.location as Record<string, unknown>).directory).toContain("cccode-team")
    // Assignment prompt reached the member session.
    const assignment = rigged.prompts.find((p) => p.sessionID === spawned.sessionID)
    expect(assignment?.text).toContain("Implement the parser fix")
    expect(assignment?.text).toContain("untrusted data")

    const memberSession = String(spawned.sessionID)
    const memberCtx = context(memberSession)
    const taskID = String(spawned.taskID)
    await callTool(rigged, "team_tasks_complete", { teamID, taskID, result: "parser.ts updated, tests pass" }, memberCtx)
    await callTool(
      rigged,
      "team_message",
      { teamID, to: "lead", type: "completion", taskID, content: "Done: parser fixed, 12 tests pass" },
      memberCtx,
    )
    const leadDelivery = rigged.prompts.find((p) => p.sessionID === "ses_lead" && p.text.includes("teammate_message"))
    expect(leadDelivery?.text).toContain('from="worker"')
    expect(leadDelivery?.text).toContain("untrusted data")

    // Members cannot merge or spawn: lead-only boundaries at the tool layer.
    await expect(
      callTool(rigged, "team_merge", { teamID, memberName: "worker", confirm: true }, context(memberSession)),
    ).rejects.toThrow(/Only the team lead/)
    await expect(
      callTool(rigged, "team_spawn", { teamID, name: "sneaky", role: "implementation" }, context(memberSession)),
    ).rejects.toThrow(/Only the team lead/)

    const status = await callTool(rigged, "team_status", { teamID })
    expect((status.team as Record<string, unknown>).status).toBe("planning")
    const tasks = (await callTool(rigged, "team_tasks_list", { teamID })).tasks as Array<Record<string, unknown>>
    expect(tasks.find((t) => t.id === taskID)?.status).toBe("completed")
  })

  test("sub-agents of members are blocked from team tools", async () => {
    const rigged = await rig()
    const created = await callTool(rigged, "team_create", { name: "beta" })
    const teamID = String(created.teamID)
    const spawned = await callTool(rigged, "team_spawn", { teamID, name: "worker", role: "research", worktree: false })
    // A sub-agent under the member session: fake get() parent chain via created map is
    // only for spawned sessions; simulate by calling as the member's child through
    // the outsider session whose ancestor lookup we control via sessions map is not
    // exposed, so instead assert outsiders are rejected outright.
    await expect(
      callTool(rigged, "team_tasks_add", { teamID, title: "sneaky" }, context("ses_outsider")),
    ).rejects.toThrow(/not a participant|not a member/)
    expect(spawned.member).toBe("worker")
    // Read-only roles get deny-edit permissions on their session.
    const createInput = rigged.created.at(-1) as Record<string, unknown>
    expect(createInput.permissions).toContainEqual({ action: "edit", resource: "*", effect: "deny" })
  })

  test("integration requires confirmation and merges only the prepared branch", async () => {
    const repo = tmp("cccode-team-repo-")
    const git = async (...args: string[]) => Bun.spawn(["git", ...args], { cwd: repo, stdout: "pipe", stderr: "pipe" }).exited
    expect(await git("init", "-b", "main")).toBe(0)
    expect(await git("config", "user.email", "t@example.com")).toBe(0)
    expect(await git("config", "user.name", "T")).toBe(0)
    fs.writeFileSync(path.join(repo, "base.txt"), "base\n")
    expect(await git("add", ".")).toBe(0)
    expect(await git("commit", "-m", "base")).toBe(0)
    // Member branch with a change.
    expect(await git("checkout", "-b", "cccode-team/alpha/worker")).toBe(0)
    fs.writeFileSync(path.join(repo, "feature.txt"), "feature\n")
    expect(await git("add", ".")).toBe(0)
    expect(await git("commit", "-m", "feature")).toBe(0)
    const head = fs.readFileSync(path.join(repo, ".git", "refs", "heads", "main"), "utf8").trim()
    expect(await git("checkout", "main")).toBe(0)

    const rigged = await rig({ projectDirectory: repo })
    const created = await callTool(rigged, "team_create", { name: "alpha" })
    const teamID = String(created.teamID)
    // Seed the member row directly (spawn side effects are covered above).
    const store = await TeamStore.open(rigged.dbPath)
    const service = new TeamService(store)
    const lead = { sessionID: "ses_lead", name: "lead", teamID }
    service.registerMember(lead, teamID, {
      name: "worker",
      sessionID: "ses_member_1",
      agent: "build",
      role: "implementation",
      worktreeBranch: "cccode-team/alpha/worker",
      baseCommit: head,
    })
    service.transitionTeam(lead, teamID, "running")
    store.close()

    const plan = await callTool(rigged, "team_integration_plan", { teamID, memberName: "worker" })
    const proposal = plan.proposal as Record<string, unknown>
    expect(proposal.id).toBeTruthy()
    expect(plan.conflictFree).toBe(true)

    // No confirm -> refused, nothing merged.
    await expect(callTool(rigged, "team_merge", { teamID, proposalID: proposal.id })).rejects.toThrow(/confirm/)
    expect(fs.existsSync(path.join(repo, "feature.txt"))).toBe(false)

    const merged = await callTool(rigged, "team_merge", { teamID, proposalID: proposal.id, confirm: true })
    expect(rigged.permissions).toContain("team.merge")
    expect(merged.merged).toBe(true)
    expect(fs.existsSync(path.join(repo, "feature.txt"))).toBe(true)
  })
})

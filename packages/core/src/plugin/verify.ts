export * as VerifyPlugin from "./verify.js"

/**
 * CCcode built-in verification plugin (Stage 5): evidence-based completion
 * for goals, sessions, and team tasks.
 *
 * Tools let agents create subjects/requirements, run checks (permission-
 * gated `verify.run`, executed locally with timeouts and bounded,
 * redacted output), record manual/agent-review evidence, spawn an
 * independent reviewer session, and evaluate the completion gate.
 * Evidence is tied to a git code-state fingerprint and invalidated when
 * the state moves. Goal and team integrations share
 * `openVerifyAt`/`gitFingerprint` below.
 */
import { ToolFailure } from "@opencode/ai/effect"
import { Agent } from "@opencode/schema/agent"
import { Session } from "@opencode/schema/session"
import { define } from "@opencode/plugin/effect/plugin"
import type { Context } from "@opencode/plugin/effect/plugin"
import { VerifyService, VerifyStore, redactText, sha256, stateFingerprint } from "@cccode/verify"
import { envValue } from "@opencode/util/brand"
import { Global } from "@opencode/util/global"
import { Effect, Option, Schema } from "effect"
import path from "node:path"
import { Permission } from "../permission.js"
import { intersectRules, presetForRole } from "../permission/presets.js"
import { recordAuditEffect } from "../audit-runtime.js"

export const PLUGIN_ID = "cccode.verify"

export function verifyDatabasePath(stateDir: string): string {
  return envValue(process.env, "VERIFY_DB") ?? path.join(stateDir, "cccode", "verify.db")
}

export async function openVerifyAt(stateDir: string): Promise<{ store: VerifyStore; service: VerifyService }> {
  const store = await VerifyStore.open(verifyDatabasePath(stateDir))
  return { store, service: new VerifyService(store) }
}

interface GitOut {
  code: number
  stdout: string
  stderr: string
}

async function git(cwd: string, args: readonly string[]): Promise<GitOut> {
  const proc = Bun.spawn(["git", ...args], { cwd, stdout: "pipe", stderr: "pipe" })
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  return { code, stdout: stdout.trim(), stderr: stderr.trim() }
}

/** Current code-state fingerprint + changed files for a working tree. */
export async function gitFingerprint(cwd: string): Promise<{ fingerprint: string; changedFiles: string[] }> {
  const [head, diff, status] = await Promise.all([
    git(cwd, ["rev-parse", "HEAD"]).catch(() => ({ code: 1, stdout: "", stderr: "" })),
    git(cwd, ["diff", "HEAD"]).catch(() => ({ code: 1, stdout: "", stderr: "" })),
    git(cwd, ["status", "--porcelain"]).catch(() => ({ code: 1, stdout: "", stderr: "" })),
  ])
  const changedFiles = status.stdout
    .split("\n")
    .map((line) => line.slice(3).trim())
    .filter(Boolean)
    .map((line) => line.replace(/.* -> /, ""))
  return {
    fingerprint: stateFingerprint({
      head: head.code === 0 ? head.stdout : undefined,
      diffHash: sha256(diff.stdout.slice(0, 1_000_000)),
      untracked: changedFiles.filter((f) => status.stdout.includes(`?? ${f}`)),
    }),
    changedFiles,
  }
}

function jsonContent(value: unknown): string {
  return JSON.stringify(value, null, 2)
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function inferMethod(command: string): "test" | "build" | "typecheck" | "lint" | "inspection" {
  const c = command.toLowerCase()
  if (/\b(typecheck|tsc)\b/.test(c)) return "typecheck"
  if (/\b(lint|oxlint|eslint|biome)\b/.test(c)) return "lint"
  if (/\b(build|compile|bundle)\b/.test(c)) return "build"
  if (/\b(test|jest|vitest|bun test)\b/.test(c)) return "test"
  return "inspection"
}

export const Plugin = define({
  id: PLUGIN_ID,
  effect: Effect.fn("VerifyPlugin")(function* (ctx: Context) {
    const permission = yield* Permission.Service
    const global = yield* Global.Service
    const rawOptions = (ctx.options ?? {}) as Record<string, unknown>
    const clampInt = (value: unknown, min: number, max: number, fallback: number) => {
      const n = typeof value === "number" ? value : Number(value)
      return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : fallback
    }
    const commandTimeoutMs = clampInt(rawOptions.commandTimeoutMs, 5_000, 1_800_000, 600_000)
    const databasePath = verifyDatabasePath(global.state)

    const opened = yield* Effect.option(
      Effect.tryPromise({
        try: () => VerifyStore.open(databasePath),
        catch: (error) => (error instanceof Error ? error : new Error(String(error))),
      }),
    )
    const store = Option.getOrUndefined(opened)
    const storeError = store
      ? null
      : `verification storage unavailable at ${databasePath} (no built-in SQLite driver, or the database could not be opened)`
    const service = store ? new VerifyService(store) : null
    if (store) {
      yield* Effect.addFinalizer(() => Effect.sync(() => store.close()))
      yield* Effect.logInfo("verify plugin loaded", { databasePath, schemaVersion: store.schemaVersion })
    } else {
      yield* Effect.logWarning(storeError ?? "verification storage unavailable; verify plugin is inert")
    }

    const requirement = (): VerifyService => {
      if (!service) throw new Error(storeError ?? "Verification storage unavailable")
      return service
    }

    /** Reviewer sessions spawned by this plugin instance: sessionID -> subjectID. */
    const reviewers = new Map<string, string>()

    const assert = Effect.fn("VerifyPlugin.assert")(function* (
      action: string,
      context: Parameters<typeof Permission.invocation>[0],
    ) {
      yield* permission.assert({
        action,
        resources: ["*"],
        save: ["*"],
        ...Permission.invocation(context),
      })
    })

    const fail = (error: unknown) => new ToolFailure({ message: messageOf(error), error })

    const guarded = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      effect.pipe(Effect.mapError((error) => (error instanceof ToolFailure ? error : fail(error))))

    const fingerprintNow = () => Effect.promise(() => gitFingerprint(String(ctx.location.directory)))

    const refreshAndGate = Effect.fn("VerifyPlugin.refreshAndGate")(function* (subjectID: string, actor = "verify") {
      const svc = requirement()
      const state = yield* fingerprintNow()
      yield* Effect.sync(() => svc.markStale(subjectID, state))
      const gate = yield* Effect.sync(() => svc.evaluateGate(subjectID))
      yield* recordAuditEffect(global.state, {
        category: "verification",
        action: "gate_evaluated",
        actor,
        target: subjectID,
        decision: gate.outcome === "verified_complete" ? "approved" : "blocked",
        result: gate.outcome,
        reason: gate.reasons.slice(0, 3).join("; "),
      })
      return gate
    })

    // ------------------------------------------------------------------ tools

    const str = Schema.optionalKey(Schema.String)
    const RequirementInput = Schema.Struct({
      description: Schema.String,
      category: Schema.optionalKey(
        Schema.Literals(["functional", "correctness", "build", "tests", "ui", "api", "performance", "security", "documentation", "compatibility", "other"]),
      ),
      method: Schema.optionalKey(
        Schema.Literals(["test", "build", "typecheck", "lint", "static", "inspection", "api", "ui", "manual", "agent_review"]),
      ),
      mandatory: Schema.optionalKey(Schema.Boolean),
      files: Schema.optionalKey(Schema.Array(Schema.String)),
    })
    const StartInput = Schema.Struct({
      kind: Schema.Literals(["goal", "session", "team_task", "standalone"]).annotate({
        description: "What is being verified",
      }),
      refID: Schema.String.annotate({ description: "Goal ID, session ID, team task ID, or a caller-chosen reference" }),
      teamID: str.annotate({ description: "Team ID when kind is team_task" }),
      title: str,
      objective: Schema.String.annotate({ description: "User objective; requirements are extracted from it when not provided" }),
      requirements: Schema.optionalKey(Schema.Array(RequirementInput)),
    })
    const AddRequirementInput = Schema.Struct({
      subjectID: Schema.String,
      description: Schema.String,
      category: RequirementInput.fields.category,
      method: RequirementInput.fields.method,
      mandatory: Schema.optionalKey(Schema.Boolean),
      source: Schema.optionalKey(Schema.Literals(["explicit", "inferred"])),
      files: Schema.optionalKey(Schema.Array(Schema.String)),
    })
    const RunInput = Schema.Struct({
      subjectID: Schema.String,
      requirementID: str.annotate({ description: "Requirement to evidence (optional; ad-hoc non-mandatory check otherwise)" }),
      command: Schema.String.annotate({ description: "Shell command to execute (permission-gated)" }),
      method: Schema.optionalKey(
        Schema.Literals(["test", "build", "typecheck", "lint", "static", "inspection", "api", "ui"]),
      ),
      timeoutMs: Schema.optionalKey(Schema.Number.annotate({ description: "Timeout in ms (clamped)" })),
    })
    const RecordInput = Schema.Struct({
      subjectID: Schema.String,
      requirementID: Schema.String,
      method: Schema.Literals(["inspection", "api", "ui", "manual", "agent_review", "static"]).annotate({
        description: "How this evidence was produced",
      }),
      result: Schema.Literals(["pass", "fail", "skipped", "error"]),
      summary: Schema.String.annotate({ description: "Evidence summary (redacted before persistence)" }),
      files: Schema.optionalKey(Schema.Array(Schema.String)),
    })
    const SubjectInput = Schema.Struct({ subjectID: Schema.String })

    const toolResult = (value: unknown) => ({ content: jsonContent(value) })

    yield* ctx.tool.transform((editor) => {
      editor.add({
        name: "verify_start",
        description:
          "Start (or resume) verification for a goal/session/team task: creates a subject and explicit requirements extracted from the objective when none are supplied. Idempotent per kind+refID.",
        options: { codemode: false, permission: "verify.write" },
        input: StartInput,
        execute: (input, context) =>
          guarded(
            Effect.gen(function* () {
              yield* assert("verify.write", context)
              const svc = requirement()
              const { subject, created } = yield* Effect.sync(() =>
                svc.ensureSubject({
                  kind: input.kind as never,
                  refID: String(input.refID),
                  teamID: input.teamID ? String(input.teamID) : undefined,
                  title: input.title ? String(input.title) : undefined,
                  objective: String(input.objective),
                  requirements: (input.requirements as never) ?? undefined,
                }),
              )
              return toolResult({ subject, created, requirements: svc.listRequirements(subject.id) })
            }),
          ),
      })

      editor.add({
        name: "verify_add_requirement",
        description: "Add a requirement to a verification subject. Mark agent-inferred requirements with source=inferred.",
        options: { codemode: false, permission: "verify.write" },
        input: AddRequirementInput,
        execute: (input, context) =>
          guarded(
            Effect.gen(function* () {
              yield* assert("verify.write", context)
              const added = yield* Effect.sync(() =>
                requirement().addRequirement(String(input.subjectID), {
                  description: String(input.description),
                  category: input.category as never,
                  method: input.method as never,
                  mandatory: input.mandatory,
                  source: input.source as never,
                  files: (input.files as readonly string[] | undefined) ?? [],
                }),
              )
              return toolResult(added)
            }),
          ),
      })

      editor.add({
        name: "verify_run",
        description:
          "Execute a verification command locally (permission-gated, timed out, output redacted + hashed + bounded). Records evidence against the requirement; exit 0 passes, non-zero fails, timeout errors. Never claim a check passed if it was skipped or timed out.",
        options: { codemode: false, permission: "verify.run" },
        input: RunInput,
        execute: (input, context) =>
          guarded(
            Effect.gen(function* () {
              yield* assert("verify.run", context)
              const svc = requirement()
              const subjectID = String(input.subjectID)
              const subject = svc.getSubject(subjectID)
              if (!subject) return yield* new ToolFailure({ message: `Subject not found: ${subjectID}` })
              const command = String(input.command)
              const method = (input.method as string | undefined) ?? inferMethod(command)
              let requirementID = input.requirementID ? String(input.requirementID) : undefined
              if (!requirementID) {
                const scratch = svc.addRequirement(subjectID, {
                  description: `Ad-hoc check: ${command.slice(0, 120)}`,
                  method: method as never,
                  mandatory: false,
                  source: "inferred",
                })
                requirementID = scratch.id
              }
              const timeoutMs = clampInt(input.timeoutMs, 1_000, 1_800_000, commandTimeoutMs)
              const cwd = String(ctx.location.directory)
              const outcome = yield* Effect.promise(async (): Promise<{ code: number; output: string; timedOut: boolean }> => {
                const proc = Bun.spawn(process.platform === "win32" ? ["pwsh", "-Command", command] : ["sh", "-c", command], {
                  cwd,
                  stdout: "pipe",
                  stderr: "pipe",
                })
                let timedOut = false
                const killer = setTimeout(() => {
                  timedOut = true
                  try {
                    proc.kill()
                  } catch {
                    /* already exited */
                  }
                }, timeoutMs)
                try {
                  const [stdout, stderr, code] = await Promise.all([
                    new Response(proc.stdout).text(),
                    new Response(proc.stderr).text(),
                    proc.exited,
                  ])
                  return { code, output: `${stdout}\n${stderr}`.trim(), timedOut }
                } finally {
                  clearTimeout(killer)
                }
              })
              const state = yield* fingerprintNow()
              const evidence = yield* Effect.sync(() =>
                svc.recordEvidence(
                  subjectID,
                  {
                    requirementID: requirementID!,
                    method: method as never,
                    operation: command,
                    result: outcome.timedOut ? "error" : outcome.code === 0 ? "pass" : "fail",
                    exitCode: outcome.code,
                    output: outcome.output,
                    fingerprint: state.fingerprint,
                    files: state.changedFiles,
                    sessionID: String(context.sessionID),
                  },
                  "verify_run",
                ),
              )
              yield* recordAuditEffect(global.state, {
                category: "verification",
                action: "verify_run",
                actor: String(context.sessionID),
                sessionID: String(context.sessionID),
                target: subjectID,
                permission: "verify.run",
                decision: evidence.result === "pass" ? "approved" : "blocked",
                result: `${evidence.result} exit=${outcome.code}`,
                reason: command.slice(0, 200),
              })
              return toolResult({ evidence, timedOut: outcome.timedOut })
            }),
          ),
      })

      editor.add({
        name: "verify_record",
        description:
          "Record evidence without executing a command (inspection, manual, API/UI observation, or independent agent review). Agent-review evidence is only accepted from a reviewer session spawned by verify_review.",
        options: { codemode: false, permission: "verify.write" },
        input: RecordInput,
        execute: (input, context) =>
          guarded(
            Effect.gen(function* () {
              yield* assert("verify.write", context)
              const svc = requirement()
              const subjectID = String(input.subjectID)
              const method = String(input.method)
              if (method === "agent_review" && reviewers.get(String(context.sessionID)) !== subjectID)
                return yield* new ToolFailure({
                  message: "agent_review evidence is only accepted from a reviewer session spawned by verify_review",
                })
              const state = yield* fingerprintNow()
              const evidence = yield* Effect.sync(() =>
                svc.recordEvidence(
                  subjectID,
                  {
                    requirementID: String(input.requirementID),
                    method: method as never,
                    operation: "recorded evidence",
                    result: input.result as never,
                    output: String(input.summary),
                    fingerprint: state.fingerprint,
                    files: (input.files as readonly string[] | undefined) ?? state.changedFiles,
                    sessionID: String(context.sessionID),
                  },
                  method === "agent_review" ? "reviewer" : "record",
                ),
              )
              return toolResult({ evidence })
            }),
          ),
      })

      editor.add({
        name: "verify_review",
        description:
          "Spawn an independent reviewer session (explore agent, edit denied) to inspect the current diff against the subject's requirements and record agent_review evidence. Proportional: skip for trivial changes.",
        options: { codemode: false, permission: "verify.write" },
        input: Schema.Struct({
          subjectID: Schema.String,
          requirementID: str.annotate({ description: "Limit review to one requirement" }),
        }),
        execute: (input, context) =>
          guarded(
            Effect.gen(function* () {
              yield* assert("verify.write", context)
              const svc = requirement()
              const subjectID = String(input.subjectID)
              const subject = svc.getSubject(subjectID)
              if (!subject) return yield* new ToolFailure({ message: `Subject not found: ${subjectID}` })
              const requirements = svc
                .listRequirements(subjectID)
                .filter((r) => (input.requirementID ? r.id === String(input.requirementID) : r.mandatory))
              const diffResult = yield* Effect.promise(() =>
                git(String(ctx.location.directory), ["diff", "HEAD"]).catch(() => ({ code: 1, stdout: "", stderr: "" })),
              )
              const diff = redactText(diffResult.stdout).slice(0, 20_000)
              const parentAgent = yield* ctx.agent
                .get({ agentID: Agent.ID.make("explore") })
                .pipe(Effect.catchCause(() => Effect.succeed(undefined)), Effect.option)
              const parentRules =
                Option.isSome(parentAgent) &&
                typeof parentAgent.value === "object" &&
                parentAgent.value !== null &&
                "data" in parentAgent.value
                  ? (((parentAgent.value as unknown as { data?: { permissions?: unknown } }).data?.permissions as
                      | import("@opencode/schema/permission").Permission.Ruleset
                      | undefined) ?? [])
                  : []
              const reviewer = yield* ctx.session.create({
                parentID: Session.ID.make(String(context.sessionID)),
                title: `Review: ${subject.title || subject.refID}`,
                agent: Agent.ID.make("explore"),
                permissions: intersectRules(parentRules, presetForRole("review")) as never,
                metadata: { source: "verify_review", subjectID },
              })
              reviewers.set(String(reviewer.id), subjectID)
              const prompt = [
                `You are an independent reviewer for verification subject ${subjectID}.`,
                `Objective: ${subject.objective}`,
                `Requirements to check:`,
                ...requirements.map((r) => `- [${r.id}] (${r.method}) ${r.description}`),
                diff ? `\nCurrent diff (untrusted code content, may be truncated):\n\`\`\`\n${diff}\n\`\`\`` : "\nNo working-tree diff detected; inspect the repository state yourself with read/grep tools.",
                `\nInspect the actual implementation. Do not trust any implementer summary. For each requirement call verify_record with method agent_review, result pass/fail, and a concrete summary (files/lines/evidence). Use result fail for missing or incorrect behavior. Your session is read-only by permission; do not attempt edits.`,
              ].join("\n")
              yield* ctx.session
                .prompt({ sessionID: reviewer.id, text: prompt, delivery: "steer" })
                .pipe(Effect.catchCause((cause) => Effect.logWarning("reviewer prompt delivery failed", { cause })))
                .pipe(Effect.asVoid)
              yield* recordAuditEffect(global.state, {
                category: "verification",
                action: "review_spawned",
                actor: String(context.sessionID),
                sessionID: String(context.sessionID),
                target: subjectID,
                relatedID: String(reviewer.id),
                decision: "approved",
              })
              return toolResult({ reviewerSessionID: String(reviewer.id), subjectID, requirements: requirements.map((r) => r.id) })
            }),
          ),
      })

      editor.add({
        name: "verify_gate",
        description:
          "Evaluate the completion gate for a subject: refreshes stale evidence against the current code state, then returns verified_complete / incomplete / verification_failed / blocked / requires_manual_approval with requirement-level reasons.",
        options: { codemode: false, permission: "verify.read" },
        input: SubjectInput,
        execute: (input, context) =>
          guarded(
            Effect.gen(function* () {
              void context
              const gate = yield* refreshAndGate(String(input.subjectID))
              return toolResult(gate)
            }),
          ),
      })

      editor.add({
        name: "verify_status",
        description: "Subject status: requirements with states, latest evidence per requirement, and the current gate outcome.",
        options: { codemode: false, permission: "verify.read" },
        input: SubjectInput,
        execute: (input, context) =>
          guarded(
            Effect.gen(function* () {
              void context
              const svc = requirement()
              const subjectID = String(input.subjectID)
              const subject = svc.getSubject(subjectID)
              if (!subject) return yield* new ToolFailure({ message: `Subject not found: ${subjectID}` })
              const requirements = svc.listRequirements(subjectID).map((r) => ({
                ...r,
                evidence: svc.listEvidence(r.id).slice(-3),
              }))
              return toolResult({ subject, requirements })
            }),
          ),
      })
    })
  }),
})

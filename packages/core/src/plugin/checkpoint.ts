export * as CheckpointPlugin from "./checkpoint.js"

/**
 * CCcode built-in checkpoint plugin (Stage 3): durable task checkpoints,
 * a tool-execution journal, safe crash recovery planning, and compaction
 * integration. Ported from checkpoint-orchestrator (MIT, Copyright 2026
 * Evan), adapted to the OpenCode 2.5.1 Effect plugin API and extended
 * with the journal/resume planner the upstream plugin did not have.
 *
 * Storage is a separate SQLite database at `<state>/cccode/checkpoint.db`;
 * the core OpenCode database schema is untouched. The plugin is
 * observational: journal writes never fail a tool call, recovery never
 * replays anything, and resumption returns control to the existing
 * session runner in the original session.
 */
import { Message, SystemPart, ToolFailure } from "@opencode/ai/effect"
import { Session } from "@opencode/schema/session"
import { define } from "@opencode/plugin/effect/plugin"
import type { Context } from "@opencode/plugin/effect/plugin"
import { Global } from "@opencode/util/global"
import { envValue } from "@opencode/util/brand"
import { Cause, Effect, Option, Schema, Stream } from "effect"
import path from "path"
import { classifyTool, type ToolInfoLike } from "../checkpoint/classify.js"
import { redactError, redactString, summarizeForJournal } from "../checkpoint/redact.js"
import { recordAuditEffect } from "../audit-runtime.js"
import { CheckpointService, DEFAULT_SERVICE_OPTIONS } from "../checkpoint/service.js"
import { CheckpointStore } from "../checkpoint/store.js"
import type { CheckpointData, SessionRef } from "../checkpoint/types.js"
import { canonicalJson, clampArray, clampInt, clampString, isStatus, sha256 } from "../checkpoint/util.js"
import { Permission } from "../permission.js"

export const PLUGIN_ID = "cccode.checkpoint"

const PRE_RISK_SNAPSHOT_INTERVAL_MS = 60_000

const stringList = Schema.optionalKey(Schema.Array(Schema.String))

const SaveInput = Schema.Struct({
  title: Schema.optionalKey(Schema.String.annotate({ description: "Short task title" })),
  objective: Schema.optionalKey(Schema.String.annotate({ description: "What the task is trying to achieve" })),
  status: Schema.optionalKey(
    Schema.Literals(["not_started", "in_progress", "blocked", "done"]).annotate({
      description: "Task status",
    }),
  ),
  summary: Schema.optionalKey(Schema.String.annotate({ description: "Free-form summary of where things stand" })),
  currentPlan: stringList.annotate({ description: "The current plan steps" }),
  completedSteps: stringList.annotate({ description: "Genuinely completed steps only" }),
  nextSteps: stringList.annotate({ description: "Remaining steps, in order" }),
  blockers: stringList.annotate({ description: "Current blockers" }),
  filesTouched: stringList.annotate({ description: "Files created or modified so far" }),
  notes: stringList.annotate({ description: "Notes a future resume must not lose" }),
  snapshotName: Schema.optionalKey(
    Schema.String.annotate({ description: "Optional name to tag this save as a restorable snapshot" }),
  ),
})

const NameInput = Schema.Struct({
  name: Schema.String.annotate({ description: "Snapshot name" }),
})

const EmptyInput = Schema.Struct({})

const ResumeInput = Schema.Struct({
  confirm: Schema.optionalKey(
    Schema.Boolean.annotate({
      description: "Caller confirms uncertain operations were inspected; recorded on the plan",
    }),
  ),
  approveExecutionIDs: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description: "Execution IDs the user inspected and approved proceeding with (still inspect-first)",
    }),
  ),
})

const HistoryInput = Schema.Struct({
  limit: Schema.optionalKey(Schema.Number.annotate({ description: "Maximum executions to return (default 100)" })),
})

function jsonContent(value: unknown): string {
  return JSON.stringify(value, null, 2)
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function isJournaledTool(tool: string): boolean {
  // Checkpoint tools operate on the journal itself; journaling them would
  // recurse. The Code Mode `execute` wrapper is skipped because its inner
  // calls are journaled individually through the same hooks.
  return tool !== "execute" && !tool.startsWith("checkpoint_")
}

/** Resolves the session -> project mapping that scopes every operation. */
class SessionResolver {
  private readonly cache = new Map<string, SessionRef>()

  constructor(
    private readonly ctx: Context,
    private readonly fallbackProject: { id: string; directory: string },
  ) {}

  private fallback(sessionID: string): SessionRef {
    return {
      sessionID,
      projectID: this.fallbackProject.id,
      projectDirectory: this.fallbackProject.directory,
    }
  }

  resolve(sessionID: string): Effect.Effect<SessionRef> {
    const cached = this.cache.get(sessionID)
    if (cached) return Effect.succeed(cached)
    const base = this.fallback(sessionID)
    return this.ctx.session
      .get({ sessionID: sessionID as Session.ID })
      .pipe(
        Effect.map((info) => {
          const record = info as { projectID?: unknown; parentID?: unknown; title?: unknown } | undefined
          const projectID =
            typeof record?.projectID === "string" && record.projectID.length > 0 ? record.projectID : base.projectID
          const ref: SessionRef = {
            sessionID,
            projectID,
            projectDirectory:
              projectID === this.fallbackProject.id ? this.fallbackProject.directory : base.projectDirectory,
            parentID: typeof record?.parentID === "string" ? record.parentID : undefined,
            title: typeof record?.title === "string" ? record.title : undefined,
          }
          this.cache.set(sessionID, ref)
          return ref
        }),
        Effect.catchCause(() => Effect.succeed(base)),
      )
  }

  forget(sessionID: string): void {
    this.cache.delete(sessionID)
  }
}

export const Plugin = define({
  id: PLUGIN_ID,
  effect: Effect.fn("CheckpointPlugin")(function* (ctx: Context) {
    const permission = yield* Permission.Service
    const global = yield* Global.Service
    const options = (ctx.options ?? {}) as Record<string, unknown>
    const historyLimit = clampInt(
      options.historyLimit,
      1,
      1_000,
      DEFAULT_SERVICE_OPTIONS.historyLimit,
    )
    const autosaveEvery =
      options.autosaveEvery === false
        ? 0
        : clampInt(options.autosaveEvery, 0, 1_000, DEFAULT_SERVICE_OPTIONS.autosaveEvery)
    const maxInjectionChars = clampInt(
      options.maxInjectionChars,
      1_000,
      200_000,
      DEFAULT_SERVICE_OPTIONS.maxInjectionChars,
    )
    const databasePath =
      envValue(process.env, "CHECKPOINT_DB") ?? path.join(global.state, "cccode", "checkpoint.db")

    const opened = yield* Effect.option(
      Effect.tryPromise({
        try: () => CheckpointStore.open(databasePath, { historyLimit }),
        catch: (error) => (error instanceof Error ? error : new Error(String(error))),
      }),
    )
    const store = Option.getOrUndefined(opened)
    const storeError = store
      ? null
      : "checkpoint storage unavailable (no built-in SQLite driver, or the database could not be opened); " +
        `see logs for the path (${databasePath})`

    const service = store
      ? new CheckpointService(
          store,
          { historyLimit, autosaveEvery, maxInjectionChars },
          {
            info: (message, extra) => console.log("[cccode-checkpoint]", message, extra ?? ""),
            warn: (message, extra) => console.warn("[cccode-checkpoint]", message, extra ?? ""),
            error: (message, extra) => console.error("[cccode-checkpoint]", message, extra ?? ""),
          },
        )
      : null

    if (store) {
      yield* Effect.addFinalizer(() => Effect.sync(() => store.close()))
      yield* Effect.logInfo("checkpoint plugin loaded", {
        databasePath,
        journalMode: store.journalModeInUse,
        schemaVersion: store.schemaVersion,
      })
      // Boot scan: sessions from a previous process with uncertain tool
      // operations get persisted resume plans. Nothing is auto-run.
      yield* Effect.sync(() => service?.bootScan(String(ctx.location.project.id))).pipe(
        Effect.catchCause((cause) => Effect.logWarning("checkpoint boot scan failed", { cause })),
      )
    } else {
      yield* Effect.logWarning(storeError ?? "checkpoint storage unavailable; checkpoint plugin is inert")
    }

    const projectDirectory = String(ctx.location.project.canonical ?? ctx.location.project.directory ?? ctx.location.directory)
    const resolver = new SessionResolver(ctx, {
      id: String(ctx.location.project.id),
      directory: projectDirectory,
    })
    const lastPreRiskSnapshot = new Map<string, number>()

    const requirement = (): CheckpointService => {
      if (!service) throw new Error(storeError ?? "Checkpoint storage unavailable")
      return service
    }

    // ------------------------------------------------------------- permissions
    // Mutations assert `checkpoint.*` actions through the existing
    // permission engine. Reads rely on whole-tool catalog filtering via the
    // `checkpoint.read` permission option (a deny rule hides the tools);
    // they touch only the caller's own redacted session state.
    const assert = Effect.fn("CheckpointPlugin.assert")(function* (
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

    const fail = (error: unknown) =>
      new ToolFailure({ message: messageOf(error), error: redactError(error) })

    const toolResult = (value: unknown) => ({ content: jsonContent(value) })

    const runRead = <A>(effect: () => A): Effect.Effect<{ content: string }> =>
      Effect.sync(() => {
        try {
          return toolResult(effect())
        } catch (error) {
          return toolResult({ ok: false, error: messageOf(error) })
        }
      })

    // ------------------------------------------------------------------ tools

    yield* ctx.tool.transform((editor) => {
      editor.add({
        name: "checkpoint_save",
        description:
          "Save or update this session's persistent task state for recovery or handoff. Fields replace the corresponding stored fields; omitted fields are preserved. Paste only genuinely completed work into completedSteps. Optionally pass snapshotName to tag this save as a restorable snapshot. State is stored per session and cannot be read by other sessions.",
        options: { codemode: false, permission: "checkpoint.write" },
        input: SaveInput,
        execute: (input, context) =>
          Effect.gen(function* () {
            yield* assert("checkpoint.write", context).pipe(Effect.mapError(fail))
            const ref = yield* resolver.resolve(String(context.sessionID))
            const args = input as Record<string, unknown>
            const snapshotName = clampString(args.snapshotName, 200)
            const redacted = (value: unknown, max: number) => {
              const clamped = clampString(value, max)
              return clamped === undefined ? undefined : redactString(clamped)
            }
            const redactedList = (value: unknown) =>
              clampArray(value, 1_000)?.map((item) => redactString(item))
            const outcome = yield* Effect.sync(() =>
              requirement().save(
                ref,
                {
                  task: {
                    title: redacted(args.title, 50_000),
                    objective: redacted(args.objective, 50_000),
                    status: isStatus(args.status) ? args.status : undefined,
                  },
                  summary: redacted(args.summary, 10_000),
                  currentPlan: redactedList(args.currentPlan),
                  completedSteps: redactedList(args.completedSteps),
                  nextSteps: redactedList(args.nextSteps),
                  blockers: redactedList(args.blockers),
                  filesTouched: redactedList(args.filesTouched),
                  notes: redactedList(args.notes),
                } satisfies Partial<CheckpointData>,
                { origin: "tool", ...(snapshotName ? { snapshotName } : {}) },
              ),
            )
            return toolResult(outcome.data)
          }),
      })

      editor.add({
        name: "checkpoint_load",
        description: "Load this session's full current checkpoint state.",
        options: { codemode: false, permission: "checkpoint.read" },
        input: EmptyInput,
        execute: (_input, context) =>
          Effect.gen(function* () {
            const ref = yield* resolver.resolve(String(context.sessionID))
            return yield* runRead(() => {
              const stored = requirement().load(ref)
              return stored ? stored.data : { exists: false }
            })
          }),
      })

      editor.add({
        name: "checkpoint_status",
        description:
          "Quick status for this session: whether a checkpoint exists, when it was updated, task status, step/blocker counts, journal size, open (uncertain) operations, and the recovery classification.",
        options: { codemode: false, permission: "checkpoint.read" },
        input: EmptyInput,
        execute: (_input, context) =>
          Effect.gen(function* () {
            const ref = yield* resolver.resolve(String(context.sessionID))
            return yield* runRead(() => requirement().status(ref))
          }),
      })

      editor.add({
        name: "checkpoint_list",
        description:
          "List this session's snapshots newest first, with name, savedAt, title and status. Use checkpoint_load_snapshot to inspect one and checkpoint_restore_snapshot to restore it.",
        options: { codemode: false, permission: "checkpoint.read" },
        input: EmptyInput,
        execute: (_input, context) =>
          Effect.gen(function* () {
            const ref = yield* resolver.resolve(String(context.sessionID))
            return yield* runRead(() => ({
              sessionID: ref.sessionID,
              snapshots: requirement()
                .listSnapshots(ref)
                .map((snapshot, index) => ({
                  index,
                  name: snapshot.name,
                  kind: snapshot.kind,
                  savedAt: snapshot.savedAt,
                  restoredAt: snapshot.restoredAt,
                  title: snapshot.data.task?.title ?? null,
                  status: snapshot.data.task?.status ?? null,
                })),
            }))
          }),
      })

      editor.add({
        name: "checkpoint_load_snapshot",
        description:
          "Read one named snapshot from this session's history. Read-only: it does not change the live checkpoint. Use checkpoint_restore_snapshot to promote it.",
        options: { codemode: false, permission: "checkpoint.read" },
        input: NameInput,
        execute: (input, context) =>
          Effect.gen(function* () {
            const ref = yield* resolver.resolve(String(context.sessionID))
            return yield* runRead(() => {
              const svc = requirement()
              const name = String((input as { name?: unknown }).name ?? "")
              const snapshot = svc.loadSnapshot(ref, name)
              if (!snapshot)
                return { error: "Snapshot not found", name, available: svc.listSnapshots(ref).map((e) => e.name) }
              return snapshot.data
            })
          }),
      })

      editor.add({
        name: "checkpoint_history",
        description:
          "Review this session's tool-execution journal: per-call state, side-effect class, timestamps, and redacted input/result summaries. Use it to inspect uncertain operations before retrying anything.",
        options: { codemode: false, permission: "checkpoint.read" },
        input: HistoryInput,
        execute: (input, context) =>
          Effect.gen(function* () {
            const ref = yield* resolver.resolve(String(context.sessionID))
            const limit = clampInt((input as { limit?: unknown }).limit, 1, 1_000, 100)
            return yield* runRead(() => ({
              sessionID: ref.sessionID,
              executions: requirement().journalHistory(ref, limit),
            }))
          }),
      })

      editor.add({
        name: "checkpoint_resume",
        description:
          "Plan safe recovery for this session: load the latest checkpoint, inspect unfinished tool operations, and inject a concise resume context into this same session (original history and identity preserved). The plan classifies recovery as safe, needs_confirmation, or blocked; blocked operations are never replayed. Pass approveExecutionIDs only for executions the user personally inspected and approved.",
        options: { codemode: false, permission: "checkpoint.resume" },
        input: ResumeInput,
        execute: (input, context) =>
          Effect.gen(function* () {
            yield* assert("checkpoint.resume", context).pipe(Effect.mapError(fail))
            const ref = yield* resolver.resolve(String(context.sessionID))
            const svc = requirement()
            const approvals = (input as { approveExecutionIDs?: unknown }).approveExecutionIDs
            const plan = yield* Effect.sync(() => {
              if (Array.isArray(approvals)) {
                for (const id of approvals) {
                  if (typeof id === "string") svc.decideExecution(ref, id, "approved")
                }
              }
              return svc.planResume(ref)
            })
            if (Array.isArray(approvals) && approvals.length > 0)
              yield* recordAuditEffect(global.state, {
                category: "checkpoint",
                action: "recovery_approved",
                actor: String(context.sessionID),
                sessionID: String(context.sessionID),
                target: approvals.filter((id): id is string => typeof id === "string").join(","),
                permission: "checkpoint.resume",
                decision: "approved",
                result: plan.classification,
              })
            yield* ctx.session
              .synthetic({
                sessionID: context.sessionID,
                text: plan.contextText,
                description: `Checkpoint recovery: ${plan.classification}`,
                metadata: { source: "checkpoint", classification: plan.classification, fingerprint: plan.fingerprint },
              })
              .pipe(Effect.catchCause((cause) => Effect.logWarning("failed to inject checkpoint resume context", { cause })))
            const stored = yield* Effect.sync(() => svc.load(ref))
            if (stored) yield* Effect.sync(() => svc.buildInjection(ref, stored.data))
            return toolResult({
              classification: plan.classification,
              checkpointUpdatedAt: plan.checkpointUpdatedAt,
              unresolved: plan.unresolved,
              actions: plan.actions,
              contextInjected: true,
              note: "Resume context was injected into this session. Inspect-first actions must be verified against real state before any retry; nothing was replayed automatically.",
            })
          }),
      })

      editor.add({
        name: "checkpoint_restore_snapshot",
        description:
          "Promote a named snapshot to this session's live state. The current live state is captured first as a pre-restore snapshot, so the restore can be undone by restoring that snapshot.",
        options: { codemode: false, permission: "checkpoint.restore" },
        input: NameInput,
        execute: (input, context) =>
          Effect.gen(function* () {
            yield* assert("checkpoint.restore", context).pipe(Effect.mapError(fail))
            const ref = yield* resolver.resolve(String(context.sessionID))
            const name = String((input as { name?: unknown }).name ?? "")
            const outcome = yield* runRead(() => requirement().restoreSnapshot(ref, name))
            yield* recordAuditEffect(global.state, {
              category: "checkpoint",
              action: "snapshot_restored",
              actor: String(context.sessionID),
              sessionID: String(context.sessionID),
              target: name,
              permission: "checkpoint.restore",
              decision: "approved",
            })
            return outcome
          }),
      })

      editor.add({
        name: "checkpoint_clear",
        description:
          "Delete this session's checkpoint state, snapshot history, tool journal, and resume plans. Affects only the calling session.",
        options: { codemode: false, permission: "checkpoint.clear" },
        input: EmptyInput,
        execute: (_input, context) =>
          Effect.gen(function* () {
            yield* assert("checkpoint.clear", context).pipe(Effect.mapError(fail))
            const ref = yield* resolver.resolve(String(context.sessionID))
            const outcome = yield* runRead(() => ({ cleared: true, sessionID: ref.sessionID, ...requirement().clear(ref) }))
            yield* recordAuditEffect(global.state, {
              category: "checkpoint",
              action: "checkpoint_cleared",
              actor: String(context.sessionID),
              sessionID: String(context.sessionID),
              permission: "checkpoint.clear",
              decision: "approved",
            })
            return outcome
          }),
      })

      editor.add({
        name: "checkpoint_purge",
        description:
          "Retention purge (Stage 6): without confirm=true, reports completed/failed tool executions older than the window that would be removed (dry run). With confirm=true and the checkpoint.purge permission, deletes exactly those rows transactionally. Open/interrupted executions and rows referenced by non-safe resume plans are never purged.",
        options: { codemode: false, permission: "checkpoint.purge" },
        input: Schema.Struct({
          olderThanDays: Schema.optionalKey(
            Schema.Number.annotate({ description: "Age threshold in days (default 90, clamped 1-3650)" }),
          ),
          confirm: Schema.optionalKey(
            Schema.Boolean.annotate({ description: "Must be true to delete; omitted/false is a dry run" }),
          ),
        }),
        execute: (input, context) =>
          Effect.gen(function* () {
            yield* assert("checkpoint.purge", context).pipe(Effect.mapError(fail))
            const days = clampInt((input as { olderThanDays?: unknown }).olderThanDays, 1, 3650, 90)
            const cutoff = new Date(Date.now() - days * 86_400_000).toISOString()
            const candidates = yield* Effect.sync(() => (store ? store.listPurgeCandidates(cutoff) : []))
            const plans = new Map<string, string>()
            for (const candidate of candidates) {
              if (!plans.has(candidate.sessionID)) {
                const plan = yield* Effect.sync(() => (store ? store.getResumePlan(candidate.sessionID) : null))
                plans.set(candidate.sessionID, plan && plan.classification !== "safe" ? plan.unresolved.join(",") : "")
              }
            }
            const referenced = new Set<string>()
            for (const ids of plans.values()) for (const id of ids.split(",").filter(Boolean)) referenced.add(id)
            const eligible = candidates.filter((c) => !referenced.has(c.id))
            if (input.confirm !== true)
              return toolResult({
                dryRun: true,
                cutoff,
                candidates: eligible.length,
                preservedReferenced: candidates.length - eligible.length,
                ids: eligible.map((c) => c.id),
              })
            const removed = yield* Effect.sync(() => (store ? store.purgeExecutions(eligible.map((c) => c.id)) : 0))
            yield* recordAuditEffect(global.state, {
              category: "retention",
              action: "checkpoint_executions_purged",
              actor: String(context.sessionID),
              sessionID: String(context.sessionID),
              target: `cutoff=${cutoff}`,
              permission: "checkpoint.purge",
              decision: "approved",
              result: `${removed} removed`,
            })
            return toolResult({ dryRun: false, cutoff, removed })
          }),
      })

      editor.add({
        name: "checkpoint_migrate",
        description:
          "Report checkpoint storage diagnostics: database path, schema version, integrity, journal mode, and session count. Schema migrations run forward-only at startup inside one transaction; this tool never rewrites or deletes existing data.",
        options: { codemode: false, permission: "checkpoint.migrate" },
        input: EmptyInput,
        execute: (_input, context) =>
          Effect.gen(function* () {
            yield* assert("checkpoint.migrate", context).pipe(Effect.mapError(fail))
            return yield* runRead(() => requirement().diagnostics())
          }),
      })
    })

    if (!service) return

    // ------------------------------------------------------------ journal hooks
    // Observational only: a journal failure is logged and swallowed so it
    // can never fail (or double-run) the tool call being recorded.

    yield* ctx.tool.hook("execute.before", (event) =>
      Effect.gen(function* () {
        if (!isJournaledTool(event.tool)) return
        const ref = yield* resolver.resolve(String(event.sessionID))
        const classification = classifyTool(event.tool, event.info as unknown as ToolInfoLike | undefined, event.input)
        yield* Effect.sync(() =>
          service.journalStart(ref, {
            id: String(event.id),
            tool: event.tool,
            agent: String(event.agent),
            messageID: String(event.messageID),
            sideEffect: classification.sideEffect,
            idempotencyKey: classification.idempotencyKey,
            idempotentVerified: classification.idempotentVerified,
            compensation: classification.compensation,
            inputSummary: summarizeForJournal(event.input),
            inputHash: sha256(canonicalJson(event.input)),
          }),
        )
        if (classification.sideEffect === "unsafe" || classification.sideEffect === "unknown") {
          const now = Date.now()
          const last = lastPreRiskSnapshot.get(ref.sessionID) ?? 0
          if (now - last >= PRE_RISK_SNAPSHOT_INTERVAL_MS) {
            lastPreRiskSnapshot.set(ref.sessionID, now)
            yield* Effect.sync(() => service.snapshotBeforeRisk(ref))
          }
        }
      }).pipe(
        Effect.catchCause((cause) =>
          Cause.hasInterruptsOnly(cause)
            ? Effect.interrupt
            : Effect.logWarning("checkpoint journal intent failed", { cause, tool: event.tool }),
        ),
      ),
    )

    yield* ctx.tool.hook("execute.after", (event) =>
      Effect.gen(function* () {
        if (!isJournaledTool(event.tool)) return
        const ref = yield* resolver.resolve(String(event.sessionID))
        if (event.status === "completed") {
          yield* Effect.sync(() => service.journalComplete(ref, String(event.id), event.result))
        } else {
          yield* Effect.sync(() => service.journalFail(ref, String(event.id), event.error))
        }
      }).pipe(
        Effect.catchCause((cause) =>
          Cause.hasInterruptsOnly(cause)
            ? Effect.interrupt
            : Effect.logWarning("checkpoint journal settle failed", { cause, tool: event.tool }),
        ),
      ),
    )

    // ------------------------------------------------------- prompt / context
    // Task start + periodic boundaries, and one-time resume-context
    // injection when a persisted plan exists for the session.

    yield* ctx.session.hook("prompt", (event) =>
      Effect.gen(function* () {
        const ref = yield* resolver.resolve(String(event.sessionID))
        yield* Effect.sync(() => service.tickPrompt(ref, event.prompt.text))
      }).pipe(
        Effect.catchCause((cause) => Effect.logWarning("checkpoint prompt tick failed", { cause })),
      ),
    )

    yield* ctx.session.hook("context", (event) =>
      Effect.gen(function* () {
        const ref = yield* resolver.resolve(String(event.sessionID))
        const plan = yield* Effect.sync(() => service.getResumePlan(ref))
        if (!plan) return
        if (plan.unresolved.length === 0 && plan.classification === "safe") return
        const already = yield* Effect.sync(() => service.markPlanInjected(ref, plan.fingerprint))
        if (already) return
        if (
          event.messages.some(
            (message) =>
              message.role === "user" &&
              message.content.some((part) => part.type === "text" && part.text.includes("## Checkpoint recovery context")),
          )
        )
          return
        event.messages.splice(Math.min(1, event.messages.length), 0, Message.user(plan.contextText))
      }).pipe(
        Effect.catchCause((cause) => Effect.logWarning("checkpoint resume injection failed", { cause })),
      ),
    )

    // ------------------------------------------------------------- compaction
    // Save a snapshot before compaction and inject checkpoint + recovery
    // state into the compaction request so essential recovery information
    // cannot be erased by summarization.

    yield* ctx.session.hook("compaction", (event) =>
      Effect.gen(function* () {
        const ref = yield* resolver.resolve(String(event.sessionID))
        const outcome = yield* Effect.sync(() => service.handleCompaction(ref, { synthesize: true }))
        if (outcome.injection) event.system.push(SystemPart.make(outcome.injection))
      }).pipe(
        Effect.catchCause((cause) => Effect.logWarning("checkpoint compaction hook failed", { cause })),
      ),
    )

    // ------------------------------------------------------- execution events

    yield* ctx.event
      .subscribe({
        types: ["session.execution.interrupted", "session.execution.failed", "session.deleted"],
      })
      .pipe(
        Stream.runForEach((event) => {
          const sessionID = String(event.data.sessionID)
          if (event.type === "session.deleted") {
            resolver.forget(sessionID)
            return Effect.void
          }
          return resolver.resolve(sessionID).pipe(
            Effect.flatMap((ref) => Effect.sync(() => service.handleInterruption(ref))),
            Effect.asVoid,
            Effect.catchCause((cause) =>
              Effect.logWarning("checkpoint interruption handling failed", { sessionID, cause }),
            ),
          )
        }),
        Effect.forkScoped({ startImmediately: true }),
      )
  }),
})

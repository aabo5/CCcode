export * as AuditPlugin from "./audit.js"

/**
 * CCcode built-in audit plugin (Stage 6): records permission requests and
 * decisions from the existing permission event stream into the
 * hash-chained audit log. Consequential plugin operations (team merge,
 * verify runs, checkpoint restore/clear, model-policy canary blocks)
 * record through `audit-runtime` at their execution boundaries.
 */
import { define } from "@opencode/plugin/effect/plugin"
import { Global } from "@opencode/util/global"
import { Effect, Stream } from "effect"
import { recordAuditEffect } from "../audit-runtime.js"
import { openAudit } from "../audit-runtime.js"

export const Plugin = define({
  id: "cccode.audit",
  effect: Effect.fn("AuditPlugin")(function* (ctx) {
    const global = yield* Global.Service
    const opened = yield* Effect.promise(() => openAudit(global.state)).pipe(Effect.option)
    if (opened._tag === "None") {
      yield* Effect.logWarning("audit storage unavailable; permission auditing disabled for this Location")
      return
    }
    const { store } = opened.value
    yield* Effect.addFinalizer(() => Effect.sync(() => store.close()))
    yield* Effect.logInfo("audit plugin loaded", {
      databasePath: store.path,
      schemaVersion: store.schemaVersion,
    })

    yield* ctx.event
      .subscribe({ types: ["permission.asked", "permission.replied"] })
      .pipe(
        Stream.runForEach((event) => {
          if (event.type === "permission.asked") {
            const data = event.data as {
              sessionID?: string
              action?: string
              resources?: readonly string[]
            }
            return recordAuditEffect(global.state, {
              category: "permission",
              action: "permission.requested",
              actor: String(data.sessionID ?? "unknown"),
              sessionID: data.sessionID,
              permission: data.action,
              target: (data.resources ?? []).join(",").slice(0, 500),
              decision: "ask",
            })
          }
          const data = event.data as { sessionID?: string; requestID?: string; reply?: string }
          return recordAuditEffect(global.state, {
            category: "permission",
            action: "permission.decided",
            actor: String(data.sessionID ?? "unknown"),
            sessionID: data.sessionID,
            relatedID: data.requestID,
            decision: data.reply === "reject" ? "rejected" : "approved",
            result: data.reply,
          })
        }),
        Effect.forkScoped({ startImmediately: true }),
      )
  }),
})

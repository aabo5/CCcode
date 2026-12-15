export * as MemoryPlugin from "./memory.js"

/**
 * CCcode built-in project memory (inspired by MemSearch): completed turns
 * are captured as extractive, redacted Markdown summaries under
 * `<project>/.cccode/memory/`, searched locally with BM25, and recalled
 * into context only when the prompt references past work. No server, no
 * embeddings service, and no network are involved; Markdown files are the
 * source of truth and stay human-editable and version-controllable.
 *
 * Disable with `CCCODE_MEMORY=off` (or plugin option `enabled: false`).
 * Capture runs on the experimental idle hook and never fails a session:
 * errors are logged and skipped.
 */
import { Message, ToolFailure } from "@opencode/ai/effect"
import { define } from "@opencode/plugin/effect/plugin"
import { Cause, Effect, Schema } from "effect"
import { redactError } from "../checkpoint/redact.js"
import { Permission } from "../permission.js"
import { addNote, appendEntry, getSection, memoryRoot, search } from "@cccode/memory/store"
import { summarizeTurn } from "@cccode/memory/summarize"

export const PLUGIN_ID = "cccode.memory"

const SearchInput = Schema.Struct({
  query: Schema.String.annotate({ description: "Words from the past work to find, e.g. \"redis cache ttl\"" }),
  limit: Schema.optionalKey(Schema.Int).annotate({ description: "Maximum results (default 5, max 20)" }),
})
const GetInput = Schema.Struct({
  id: Schema.String.annotate({ description: "Section id from memory_search, e.g. 2026-12-14.md#0" }),
})
const AddInput = Schema.Struct({
  text: Schema.String.annotate({ description: "Note to save to this project's memory" }),
})

const RECALL = /\b(remember|last time|previously|earlier|did we|what did we|we decided|resume where|continue where)\b/i
const MARKER = "## Relevant past work (from CCcode memory)"

function disabled(options: Record<string, unknown>): boolean {
  if (options.enabled === false) return true
  const env = (process.env.CCCODE_MEMORY ?? process.env.OPENCODE_MEMORY ?? "").toLowerCase()
  return env === "0" || env === "off" || env === "false"
}

export const Plugin = define({
  id: PLUGIN_ID,
  effect: Effect.fn("MemoryPlugin")(function* (ctx) {
    const options = (ctx.options ?? {}) as Record<string, unknown>
    if (disabled(options)) return
    const permission = yield* Permission.Service
    const root = memoryRoot(String(ctx.location.directory))

    const fail = (error: unknown) =>
      new ToolFailure({ message: error instanceof Error ? error.message : String(error), error: redactError(error) })
    const assert = Effect.fn("MemoryPlugin.assert")(function* (
      action: string,
      context: Parameters<typeof Permission.invocation>[0],
    ) {
      yield* permission.assert({ action, resources: ["*"], save: ["*"], ...Permission.invocation(context) })
    })
    yield* ctx.tool
      .transform((editor) => {
        editor.add({
          name: "memory_search",
          description:
            "Search this project's memory (past CCcode sessions summarized under .cccode/memory) by keywords. Returns ranked sections with ids; use memory_get for the full note. Prefer this before redoing past work or asking the user about earlier decisions.",
          options: { codemode: false, permission: "memory.read" },
          input: SearchInput,
          execute: (input) =>
            Effect.sync(() => ({
              content: JSON.stringify(
                {
                  results: search(root, input.query, Math.min(20, Math.max(1, input.limit ?? 5))).map((hit) => ({
                    id: hit.id,
                    file: hit.file,
                    heading: hit.heading,
                    score: hit.score,
                    snippet: hit.snippet,
                  })),
                },
                null,
                2,
              ),
            })),
        })
        editor.add({
          name: "memory_get",
          description: "Read one full memory section by id from memory_search (e.g. 2026-12-14.md#0).",
          options: { codemode: false, permission: "memory.read" },
          input: GetInput,
          execute: (input) =>
            Effect.gen(function* () {
              const section = yield* Effect.sync(() => getSection(root, input.id))
              if (!section) return yield* Effect.fail(new ToolFailure({ message: `Memory not found: ${input.id}` }))
              return { content: JSON.stringify({ id: section.id, file: section.file, text: section.text }, null, 2) }
            }),
        })
        editor.add({
          name: "memory_add",
          description:
            "Save a note to this project's memory (.cccode/memory) so future sessions can recall it. Use for durable decisions, preferences, and debugging findings worth keeping.",
          options: { codemode: false, permission: "memory.write" },
          input: AddInput,
          execute: (input, context) =>
            Effect.gen(function* () {
              yield* assert("memory.write", context).pipe(Effect.mapError(fail))
              return yield* Effect.sync(() => {
                const note = addNote(root, input.text)
                return { content: JSON.stringify({ saved: true, ...note }, null, 2) }
              })
            }),
        })
      })
      .pipe(Effect.orDie)

    // ------------------------------------------------------------- capture
    // On idle (model work finished, nothing pending), append an extractive
    // summary of the last turn. Background work still running defers the
    // capture to the next idle wake; subagent sessions are skipped.
    yield* ctx.session.hook("experimental.idle", (event) =>
      Effect.gen(function* () {
        if (event.background.length > 0) return
        const info = yield* ctx.session.get({ sessionID: event.sessionID }).pipe(Effect.option)
        if (info._tag === "None" || (info.value as { parentID?: unknown } | undefined)?.parentID) return
        const messages = yield* ctx.session.context({ sessionID: event.sessionID })
        const summary = summarizeTurn(messages)
        if (!summary) return
        yield* Effect.sync(() =>
          appendEntry(root, { sessionID: String(event.sessionID), ...summary, time: new Date() }),
        )
      }).pipe(
        Effect.catchCause((cause) =>
          Cause.hasInterruptsOnly(cause)
            ? Effect.interrupt
            : Effect.logWarning("memory capture failed", { cause, sessionID: event.sessionID }),
        ),
      ),
    )

    // --------------------------------------------------------------- recall
    // When the prompt references past work, inject the best-matching memory
    // snippets once (marked, so re-runs do not duplicate them).
    yield* ctx.session.hook("context", (event) =>
      Effect.gen(function* () {
        const lastUser = [...event.messages].reverse().find((message) => message.role === "user")
        if (!lastUser) return
        const text = lastUser.content.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n")
        if (!RECALL.test(text)) return
        if (
          event.messages.some(
            (message) =>
              message.role === "user" && message.content.some((part) => part.type === "text" && part.text.includes(MARKER)),
          )
        )
          return
        const hits = yield* Effect.sync(() => search(root, text, 2))
        if (hits.length === 0) return
        const block = [
          MARKER,
          ...hits.map((hit) => `- ${hit.heading} (${hit.file}): ${hit.snippet}`),
          "Use memory_get with the result id for the full note.",
        ]
          .join("\n")
          .slice(0, 900)
        event.messages.splice(Math.min(1, event.messages.length), 0, Message.user(block))
      }).pipe(
        Effect.catchCause((cause) =>
          Cause.hasInterruptsOnly(cause)
            ? Effect.interrupt
            : Effect.logWarning("memory recall failed", { cause }),
        ),
      ),
    )
  }),
})

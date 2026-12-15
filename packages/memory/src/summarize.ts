export * as MemorySummarize from "./summarize.js"

/**
 * Extractive turn summarization for project memory: the last human ask and
 * the assistant's final text in the turn, plus the tools used between them.
 * No model call is made — summaries are deterministic, redacted, and capped.
 */
import type { SessionMessage } from "@opencode/schema/session-message"
import { redactString } from "./redact.js"

export interface TurnSummary {
  readonly user: string
  readonly assistant: string
  readonly tools: string[]
  readonly lastMessageID: string
}

const MAX_USER = 280
const MAX_ASSISTANT = 500

function collapse(text: string, max: number): string {
  const flat = redactString(text.replace(/\s+/g, " ").trim())
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}

function textOf(message: SessionMessage.Info): string {
  if ("text" in message && typeof message.text === "string") return message.text
  if (!("content" in message) || !Array.isArray(message.content)) return ""
  return message.content.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n")
}

function toolNames(message: SessionMessage.Info): string[] {
  if (!("content" in message) || !Array.isArray(message.content)) return []
  return message.content.flatMap((part) => (part.type === "tool" ? [part.name] : []))
}

/**
 * Summarize the last completed turn in a session's messages.
 * Returns undefined when there is no human user message followed by an
 * assistant reply (incomplete turn, synthetic-only, or empty content).
 */
export function summarizeTurn(messages: readonly SessionMessage.Info[]): TurnSummary | undefined {
  let assistantIndex = -1
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]?.type === "assistant") {
      assistantIndex = i
      break
    }
  }
  if (assistantIndex < 0) return undefined
  let userIndex = -1
  for (let i = assistantIndex - 1; i >= 0; i--) {
    if (messages[i]?.type === "user") {
      userIndex = i
      break
    }
  }
  if (userIndex < 0) return undefined
  const user = collapse(textOf(messages[userIndex]!), MAX_USER)
  const lastAssistant = messages[assistantIndex]!
  const own = collapse(textOf(lastAssistant), MAX_ASSISTANT)
  const assistant =
    own ||
    collapse(
      messages
        .slice(userIndex + 1, assistantIndex + 1)
        .flatMap((message) => (message.type === "assistant" ? [textOf(message)] : []))
        .join(" "),
      MAX_ASSISTANT,
    )
  if (!user && !assistant) return undefined
  const tools: string[] = []
  for (const message of messages.slice(userIndex + 1, assistantIndex + 1)) {
    for (const name of toolNames(message)) {
      if (!tools.includes(name)) tools.push(name)
    }
  }
  return { user, assistant, tools, lastMessageID: String(lastAssistant.id) }
}

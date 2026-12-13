export * as ModelPolicyClassify from "./classify.js"

/**
 * Deterministic, local task classification. No prompt or code leaves the
 * machine: classification reads only the features the caller supplies
 * (recent user text, tool availability, size estimates, agent, kind).
 */

export type TaskClass =
  | "explore"
  | "plan"
  | "simple_change"
  | "implementation"
  | "debugging"
  | "refactor"
  | "testing"
  | "review"
  | "documentation"
  | "large_context"
  | "chat"

export interface TaskFeatures {
  /** Most recent user text (truncated by the caller). Optional at resolve time. */
  readonly text?: string
  readonly kind?: string
  readonly agentID?: string
  readonly toolCount?: number
  readonly needsTools?: boolean
  readonly estimatedTokens?: number
  readonly hasAttachments?: boolean
}

export interface Classification {
  readonly primary: TaskClass
  readonly complexity: 1 | 2 | 3 | 4 | 5
  readonly requiredContext: number
  readonly needsTools: boolean
  readonly reasons: readonly string[]
}

const LARGE_CONTEXT_TOKENS = 96_000

const DEFAULT_CONTEXT: Record<TaskClass, number> = {
  chat: 32_000,
  documentation: 32_000,
  simple_change: 32_000,
  explore: 64_000,
  testing: 64_000,
  review: 96_000,
  debugging: 96_000,
  refactor: 96_000,
  implementation: 128_000,
  plan: 128_000,
  large_context: 200_000,
}

const TOOL_CLASSES = new Set<TaskClass>(["explore", "implementation", "debugging", "refactor", "testing", "review", "plan"])

const patterns: readonly (readonly [TaskClass, number, RegExp])[] = [
  ["review", 3, /\b(review|critique|audit|assess)\b/i],
  ["debugging", 4, /\b(debug|bug|error|exception|traceback|stack trace|failing|crash|broken)\b/i],
  ["testing", 3, /\b(test|tests|testing|spec|coverage|pytest|jest|vitest)\b/i],
  ["documentation", 2, /\b(document|documentation|readme|docs|comment|explain this file)\b/i],
  ["refactor", 3, /\b(refactor|rename|extract|restructure|simplify|cleanup|clean up)\b/i],
  ["plan", 4, /\b(plan|architecture|design|roadmap|strategy|approach)\b/i],
  ["explore", 2, /\b(explore|find|search|where|locate|explain|understand|overview|survey)\b/i],
  ["simple_change", 2, /\b(typo|one[- ]line|small fix|quick fix|trivial|minor change)\b/i],
]

function clampComplexity(value: number): Classification["complexity"] {
  return Math.min(5, Math.max(1, Math.round(value))) as Classification["complexity"]
}

export function classifyTask(features: TaskFeatures): Classification {
  const reasons: string[] = []
  const estimated = features.estimatedTokens ?? 0
  const text = features.text ?? ""

  if (features.kind === "compaction") {
    reasons.push("request kind is compaction")
    return {
      primary: "large_context",
      complexity: 4,
      requiredContext: Math.max(DEFAULT_CONTEXT.large_context, Math.ceil(estimated * 1.1)),
      needsTools: false,
      reasons,
    }
  }

  let primary: TaskClass = "chat"
  let complexity = 1
  if (estimated >= LARGE_CONTEXT_TOKENS) {
    primary = "large_context"
    complexity = 5
    reasons.push(`estimated context ${estimated} tokens is large`)
  } else if (features.agentID === "plan") {
    primary = "plan"
    complexity = 4
    reasons.push("planning agent")
  } else if (features.agentID === "explore") {
    primary = "explore"
    complexity = 2
    reasons.push("exploration agent")
  } else if (text) {
    for (const [cls, score, pattern] of patterns) {
      if (pattern.test(text)) {
        primary = cls
        complexity = score
        reasons.push(`text matches ${cls} signals`)
        break
      }
    }
    if (primary === "chat" && /```|function |class |import |const |def |fn /.test(text)) {
      primary = "implementation"
      complexity = 4
      reasons.push("text contains code")
    }
  }

  if (primary === "chat" && features.agentID !== undefined && features.agentID !== "build" && features.agentID !== "title") {
    primary = "implementation"
    complexity = 3
    reasons.push(`coding agent ${features.agentID}`)
  }
  if (primary === "implementation" && complexity < 3) complexity = 3

  if (estimated > 32_000 && primary !== "large_context") {
    complexity += 1
    reasons.push(`estimated context ${estimated} tokens raises complexity`)
  }
  if (text.length > 4_000) {
    complexity += 1
    reasons.push("long user text raises complexity")
  }
  if (features.hasAttachments) complexity += 1

  const requiredContext =
    estimated > 0 ? Math.max(DEFAULT_CONTEXT[primary], Math.ceil(estimated * 1.25)) : DEFAULT_CONTEXT[primary]
  const needsTools = features.needsTools ?? ((features.toolCount ?? 0) > 0 || TOOL_CLASSES.has(primary))

  return { primary, complexity: clampComplexity(complexity), requiredContext, needsTools, reasons }
}

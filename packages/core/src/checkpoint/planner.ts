export * as CheckpointPlanner from "./planner.js"

/**
 * Safe crash-recovery planner (pure and deterministic).
 *
 * Input: the latest checkpoint plus the session's tool-execution journal.
 * Output: a classification (`safe` | `needs_confirmation` | `blocked`), one
 * action per relevant execution, the unresolved execution IDs, and concise
 * structured context for the resumed session.
 *
 * Rules:
 *  - Completed operations are done; never replayed.
 *  - Read-only operations may be repeated when still needed.
 *  - Idempotent operations may be repeated only with a verified key.
 *  - Compensable operations require their explicit compensation strategy:
 *    inspect first, repair — never replay blindly.
 *  - Unsafe and unknown operations with no recorded result are blocked:
 *    their outcome cannot be determined, so recovery needs inspection or
 *    user approval, and nothing is repeated automatically.
 *  - A recorded user approval downgrades `blocked` to
 *    `needs_confirmation` (the model still inspects before acting); it
 *    never makes an uncertain operation `safe` to replay.
 *
 * The planner never executes anything. It returns control to the existing
 * OpenCode session runner with context; there is no second engine.
 */
import type {
  CheckpointData,
  ResumeAction,
  ResumeClassification,
  ResumePlan,
  SessionRef,
  ToolExecution,
} from "./types.js"
import { contentFingerprint, sha256 } from "./util.js"

const OPEN_STATES = new Set(["intent", "running", "interrupted"])

export function isOpenExecution(execution: ToolExecution): boolean {
  return OPEN_STATES.has(execution.state)
}

function actionFor(execution: ToolExecution): ResumeAction {
  const base = {
    executionID: execution.id,
    tool: execution.tool,
    sideEffect: execution.sideEffect,
  }
  if (execution.state === "completed")
    return { ...base, evidence: "completed", action: "none", reason: "recorded as completed; do not repeat" }
  if (execution.state === "failed") {
    if (execution.sideEffect === "read_only")
      return { ...base, evidence: "failed", action: "may_repeat", reason: "read-only call failed; safe to repeat if still needed" }
    if (execution.sideEffect === "idempotent" && execution.idempotentVerified)
      return { ...base, evidence: "failed", action: "may_repeat", reason: "verified-idempotent call failed; safe to repeat with the same input" }
    if (execution.sideEffect === "compensable")
      return {
        ...base,
        evidence: "failed",
        action: "inspect_first",
        reason: `compensable call failed; inspect state first using its strategy: ${execution.compensation ?? "no strategy recorded"}`,
      }
    return {
      ...base,
      evidence: "failed",
      action: "blocked",
      reason: "call failed but its side effects cannot be proven absent; inspect before any retry",
    }
  }
  // intent / running / interrupted: no recorded result, outcome uncertain.
  if (execution.sideEffect === "read_only")
    return { ...base, evidence: "no_result", action: "may_repeat", reason: "read-only call has no recorded result; safe to repeat if still needed" }
  if (execution.sideEffect === "idempotent" && execution.idempotentVerified)
    return {
      ...base,
      evidence: "no_result",
      action: "may_repeat",
      reason: "verified-idempotent call has no recorded result; safe to repeat with the same input/key",
    }
  if (execution.sideEffect === "idempotent")
    return {
      ...base,
      evidence: "no_result",
      action: "confirm_before_retry",
      reason: "idempotent claim is unverified and there is no recorded result; confirm before repeating",
    }
  if (execution.sideEffect === "compensable") {
    if (execution.compensation !== undefined)
      return {
        ...base,
        evidence: "no_result",
        action: "inspect_first",
        reason: `compensable call may have partially completed; inspect first using its strategy: ${execution.compensation}`,
      }
    return {
      ...base,
      evidence: "no_result",
      action: "blocked",
      reason: "compensable call has no recorded result and no compensation strategy; outcome cannot be determined",
    }
  }
  // unsafe / unknown with no result.
  if (execution.approvalState === "approved")
    return {
      ...base,
      evidence: "no_result",
      action: "confirm_before_retry",
      reason: "user approved proceeding after inspection; verify the real-world state first, never replay blindly",
    }
  if (execution.approvalState === "denied")
    return { ...base, evidence: "no_result", action: "blocked", reason: "user denied retry; do not repeat this operation" }
  return {
    ...base,
    evidence: "no_result",
    action: "blocked",
    reason: `${execution.sideEffect} call has no recorded result; its outcome is uncertain and it must not be replayed without inspection or user approval`,
  }
}

function classify(actions: ResumeAction[], hasCheckpoint: boolean): ResumeClassification {
  if (!hasCheckpoint && actions.some((action) => action.action === "blocked")) return "blocked"
  if (actions.some((action) => action.action === "blocked")) return "blocked"
  if (actions.some((action) => action.action === "inspect_first" || action.action === "confirm_before_retry"))
    return "needs_confirmation"
  return "safe"
}

function renderContext(input: {
  ref: SessionRef
  checkpoint: CheckpointData | null
  classification: ResumeClassification
  actions: ResumeAction[]
  unresolved: ToolExecution[]
}): string {
  const lines: string[] = ["## Checkpoint recovery context", ""]
  lines.push(`Recovery classification: **${input.classification}**`)
  if (input.checkpoint) {
    const data = input.checkpoint
    if (data.task?.objective) lines.push("", `Objective: ${data.task.objective}`)
    if (data.task?.status) lines.push(`Checkpoint status: ${data.task.status}`)
    if (data.summary) lines.push("", `Summary: ${data.summary}`)
    const section = (label: string, items: string[] | undefined) => {
      if (items && items.length > 0) lines.push("", `${label}:`, ...items.slice(0, 20).map((item) => `- ${item}`))
    }
    section("Completed work", data.completedSteps)
    section("Next steps", data.nextSteps)
    section("Blockers", data.blockers)
    section("Current plan", data.currentPlan)
  } else {
    lines.push("", "No checkpoint exists for this session; reconstruct state from the conversation history.")
  }
  if (input.unresolved.length > 0) {
    lines.push("", "Uncertain operations (inspect before acting; do not blindly replay):")
    for (const execution of input.unresolved) {
      const action = input.actions.find((item) => item.executionID === execution.id)
      lines.push(
        `- ${execution.tool} [${execution.id}] (${execution.sideEffect}, started ${execution.startedAt}): ${action?.reason ?? "outcome unknown"}`,
      )
    }
  }
  lines.push(
    "",
    "Continue in this same session. Do not redo completed work. Never claim an interrupted operation succeeded without verifying its effects.",
  )
  return lines.join("\n")
}

export function planResume(input: {
  ref: SessionRef
  checkpoint: CheckpointData | null
  executions: readonly ToolExecution[]
  now?: string
}): ResumePlan {
  const ordered = [...input.executions].sort((a, b) =>
    a.startedAt === b.startedAt ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.startedAt < b.startedAt ? -1 : 1,
  )
  const actions = ordered.map(actionFor)
  const unresolved = ordered.filter(isOpenExecution)
  const classification = classify(actions, input.checkpoint !== null)
  const createdAt = input.now ?? new Date().toISOString()
  const fingerprint = sha256(
    JSON.stringify({
      checkpoint: contentFingerprint(input.checkpoint),
      executions: ordered.map((execution) => [
        execution.id,
        execution.state,
        execution.sideEffect,
        execution.idempotencyKey ?? "",
        execution.approvalState,
        execution.updatedAt,
      ]),
    }),
  )
  return {
    sessionID: input.ref.sessionID,
    projectID: input.ref.projectID,
    classification,
    checkpointUpdatedAt: input.checkpoint?.updatedAt ?? null,
    actions,
    unresolved: unresolved.map((execution) => execution.id),
    contextText: renderContext({
      ref: input.ref,
      checkpoint: input.checkpoint,
      classification,
      actions,
      unresolved,
    }),
    createdAt,
    fingerprint,
  }
}

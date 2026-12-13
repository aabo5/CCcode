export * as CheckpointTypes from "./types.js"

/**
 * Shared domain types for CCcode checkpoints (Stage 3).
 *
 * Ported and extended from checkpoint-orchestrator (MIT, Copyright 2026 Evan):
 * the checkpoint payload shape is unchanged, with a durable tool-execution
 * journal and resume plans added alongside it. No dependency on the OpenCode
 * SDK, so the policy logic stays unit-testable with temporary databases.
 */

/** Version of the serialized checkpoint payload (`CheckpointData.version`). */
export const PAYLOAD_SCHEMA_VERSION = 3

/**
 * Version of the checkpoint SQLite schema (`PRAGMA user_version`).
 * `LATEST_SCHEMA_VERSION` in `schema.ts` is derived from the migration list
 * and is authoritative; a test asserts the two agree.
 */
export const DB_SCHEMA_VERSION = 3

export const STATUSES = ["not_started", "in_progress", "blocked", "done"] as const

export type CheckpointStatus = (typeof STATUSES)[number]

export interface TaskState {
  title?: string
  objective?: string
  status?: CheckpointStatus
}

/**
 * The task-continuity payload. Persisted as the authoritative per-session
 * state; large or sensitive data belongs behind hashes/references, not here.
 */
export interface CheckpointData {
  version: number
  updatedAt: string
  task?: TaskState
  summary?: string
  currentPlan?: string[]
  completedSteps?: string[]
  nextSteps?: string[]
  blockers?: string[]
  filesTouched?: string[]
  notes?: string[]
}

/** How a snapshot came to exist. */
export type SnapshotKind = "auto" | "named" | "pre-restore" | "pre-risk" | "legacy" | "adopted"

/** A persisted snapshot row. */
export interface SnapshotRecord {
  id: number
  name: string
  kind: SnapshotKind
  savedAt: string
  schemaVersion: number
  restoredAt: string | null
  data: CheckpointData
}

/** A stored checkpoint plus storage-level metadata. */
export interface StoredCheckpoint {
  data: CheckpointData
  synthesized: boolean
  createdAt: string
  updatedAt: string
}

/** Identity of the OpenCode session and project a checkpoint belongs to. */
export interface SessionRef {
  sessionID: string
  projectID: string
  /** Best-effort canonical project directory; used for project scoping. */
  projectDirectory: string
  parentID?: string
  title?: string
}

/** Per-session runtime state that must survive plugin reloads. */
export interface SessionRuntime {
  messagesSinceSave: number
  lastInjectedHash: string
  lastAutosaveAt: string | null
}

export function emptyRuntime(): SessionRuntime {
  return { messagesSinceSave: 0, lastInjectedHash: "", lastAutosaveAt: null }
}

/**
 * What a tool call can do to the world beyond the conversation. Recovery
 * rules key off this classification; an unclassified tool is `unknown` and
 * is treated as unsafe. Never assume an operation is safe to repeat merely
 * because it failed or has no recorded result.
 */
export const SIDE_EFFECTS = ["read_only", "idempotent", "compensable", "unsafe", "unknown"] as const

export type SideEffect = (typeof SIDE_EFFECTS)[number]

export const EXECUTION_STATES = ["intent", "running", "completed", "failed", "interrupted"] as const

export type ExecutionState = (typeof EXECUTION_STATES)[number]

export const APPROVAL_STATES = ["none", "pending", "approved", "denied"] as const

export type ApprovalState = (typeof APPROVAL_STATES)[number]

/** One durable tool-execution journal row. */
export interface ToolExecution {
  /** Unique execution ID: the tool call ID issued by the runtime. */
  id: string
  sessionID: string
  projectID: string
  tool: string
  agent?: string
  messageID?: string
  state: ExecutionState
  sideEffect: SideEffect
  /** Stable key for safe repetition, present only for verified-idempotent calls. */
  idempotencyKey?: string
  idempotentVerified: boolean
  /** Explicit compensation strategy, present only for compensable calls. */
  compensation?: string
  /** Redacted, truncated input summary; never raw secrets. */
  inputSummary?: string
  /** SHA-256 of the canonical (unredacted) input, for equality checks only. */
  inputHash?: string
  resultSummary?: string
  resultHash?: string
  error?: string
  approvalState: ApprovalState
  startedAt: string
  updatedAt: string
  completedAt?: string
}

export type ResumeClassification = "safe" | "needs_confirmation" | "blocked"

export type ResumeActionKind =
  | "none"
  | "may_repeat"
  | "inspect_first"
  | "confirm_before_retry"
  | "blocked"

export interface ResumeAction {
  executionID: string
  tool: string
  sideEffect: SideEffect
  /** What the evidence proves about this call's outcome. */
  evidence: "completed" | "failed" | "no_result"
  action: ResumeActionKind
  reason: string
}

export interface ResumePlan {
  sessionID: string
  projectID: string
  classification: ResumeClassification
  /** ISO timestamp of the checkpoint this plan was built from, if any. */
  checkpointUpdatedAt: string | null
  actions: ResumeAction[]
  /** Open (intent/running/interrupted) execution IDs, oldest first. */
  unresolved: string[]
  /** Concise structured context safe to inject into the resumed session. */
  contextText: string
  createdAt: string
  /** Deterministic fingerprint of the inputs the plan was derived from. */
  fingerprint: string
}

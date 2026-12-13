/**
 * Domain types for CCcode teams (Stage 4).
 *
 * Adapted from opencode-ensemble (MIT, Copyright 2026 opencode-ensemble
 * contributors): member/execution state machines and the team/member/task/
 * message model. Task and team lifecycles are tightened per the CCcode
 * specification (explicit transitions, dependency-gated scheduling,
 * integration proposals).
 */

export const DB_SCHEMA_VERSION = 2

export const TEAM_STATUSES = [
  "created",
  "planning",
  "running",
  "waiting",
  "integrating",
  "needs_approval",
  "interrupted",
  "completed",
  "failed",
  "cancelled",
  "archived",
] as const
export type TeamStatus = (typeof TEAM_STATUSES)[number]

/** Valid team lifecycle transitions. Anything else is rejected. */
export const TEAM_TRANSITIONS: Readonly<Record<TeamStatus, readonly TeamStatus[]>> = {
  created: ["planning", "running", "cancelled", "failed"],
  planning: ["running", "waiting", "cancelled", "failed"],
  running: ["waiting", "integrating", "needs_approval", "interrupted", "completed", "failed", "cancelled"],
  waiting: ["running", "integrating", "interrupted", "cancelled", "failed"],
  integrating: ["needs_approval", "running", "interrupted", "completed", "failed"],
  needs_approval: ["integrating", "running", "cancelled"],
  interrupted: ["running", "waiting", "cancelled", "failed"],
  completed: ["archived"],
  failed: ["cancelled", "archived"],
  cancelled: ["archived"],
  archived: [],
}

export const MEMBER_STATUSES = ["ready", "busy", "shutdown_requested", "shutdown", "error", "interrupted"] as const
export type MemberStatus = (typeof MEMBER_STATUSES)[number]

export const EXECUTION_STATUSES = [
  "idle",
  "starting",
  "running",
  "cancelling",
  "cancelled",
  "completed",
  "failed",
  "timed_out",
] as const
export type ExecutionStatus = (typeof EXECUTION_STATUSES)[number]

export const ROLES = ["coordinator", "research", "implementation", "review", "testing"] as const
export type Role = (typeof ROLES)[number]

export const TASK_STATUSES = [
  "pending",
  "ready",
  "assigned",
  "running",
  "blocked",
  "awaiting_review",
  "completed",
  "failed",
  "cancelled",
] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

export const PRIORITIES = ["high", "medium", "low"] as const
export type Priority = (typeof PRIORITIES)[number]

export const MESSAGE_TYPES = [
  "direct",
  "broadcast",
  "task_update",
  "completion",
  "blocker",
  "review_request",
  "approval_request",
  "recovery",
  "notice",
] as const
export type MessageType = (typeof MESSAGE_TYPES)[number]

export const PROPOSAL_STATUSES = ["proposed", "approved", "rejected", "merged", "failed"] as const
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number]

/** Sender name reserved for the team lead session. */
export const LEAD_NAME = "lead"

export interface Team {
  id: string
  name: string
  projectID: string
  projectDirectory: string
  leadSessionID: string
  leadAgent?: string
  status: TeamStatus
  checkpointRef?: string
  recoveryNote?: string
  lastWakeAt: string | null
  createdAt: string
  updatedAt: string
}

export interface Member {
  teamID: string
  name: string
  sessionID: string
  agent: string
  role: Role
  status: MemberStatus
  executionStatus: ExecutionStatus
  model?: string
  worktreeDir?: string
  worktreeBranch?: string
  baseCommit?: string
  preservedBranch?: string
  checkpointRef?: string
  currentTaskID?: string
  lastActivityAt: string
  lastNudgedAt?: string
  recoveryNote?: string
  createdAt: string
  updatedAt: string
}

export interface TeamTask {
  id: string
  teamID: string
  title: string
  description: string
  status: TaskStatus
  priority: Priority
  assignee?: string
  dependsOn: string[]
  files: string[]
  worktreeDir?: string
  resultSummary?: string
  error?: string
  checkpointRef?: string
  retryCount: number
  createdAt: string
  updatedAt: string
  completedAt?: string
}

export interface TeamMessage {
  id: string
  teamID: string
  senderName: string
  senderSessionID: string
  /** Member name, or LEAD_NAME for the lead. One row per recipient. */
  recipientName: string
  type: MessageType
  taskID?: string
  content: string
  delivered: boolean
  read: boolean
  createdAt: string
  deliveredAt?: string
  readAt?: string
}

export interface IntegrationProposal {
  id: string
  teamID: string
  memberName: string
  branch: string
  baseCommit: string
  targetBranch: string
  targetHead?: string
  diffSummary: string
  status: ProposalStatus
  createdAt: string
  updatedAt: string
  decidedAt?: string
}

export interface TeamEvent {
  id: number
  teamID: string
  kind: string
  actor: string
  detail: string
  createdAt: string
}

export interface TeamLimits {
  maxMembers: number
  maxActiveTeamsPerLead: number
  maxConcurrentRunning: number
  maxMessageChars: number
  maxTasksPerTeam: number
  stallNudgeMs: number
  stallTimeoutMs: number
}

export const DEFAULT_LIMITS: TeamLimits = {
  maxMembers: 8,
  maxActiveTeamsPerLead: 4,
  maxConcurrentRunning: 4,
  maxMessageChars: 20_000,
  maxTasksPerTeam: 500,
  stallNudgeMs: 10 * 60_000,
  stallTimeoutMs: 30 * 60_000,
}

export interface WatchdogAction {
  kind: "nudge" | "timeout"
  teamID: string
  memberName: string
  sessionID: string
  idleMs: number
}

export interface RecoveryReport {
  teamsScanned: number
  membersInterrupted: number
  tasksBlocked: number
  missingWorktrees: number
}

/**
 * Domain types for the CCcode verification pipeline (Stage 5).
 *
 * A *subject* is anything that can be declared complete: a goal, a normal
 * session task, a team task, or a standalone user task. Requirements hang
 * off subjects; evidence is recorded against requirements; the completion
 * gate evaluates subjects from requirements + fresh evidence only.
 */

export const DB_SCHEMA_VERSION = 1

export const SUBJECT_KINDS = ["goal", "session", "team_task", "standalone"] as const
export type SubjectKind = (typeof SUBJECT_KINDS)[number]

export const CATEGORIES = [
  "functional",
  "correctness",
  "build",
  "tests",
  "ui",
  "api",
  "performance",
  "security",
  "documentation",
  "compatibility",
  "other",
] as const
export type Category = (typeof CATEGORIES)[number]

export const METHODS = [
  "test",
  "build",
  "typecheck",
  "lint",
  "static",
  "inspection",
  "api",
  "ui",
  "manual",
  "agent_review",
] as const
export type Method = (typeof METHODS)[number]

export const REQUIREMENT_STATUSES = [
  "pending",
  "in_progress",
  "passed",
  "failed",
  "blocked",
  "needs_manual_review",
  "not_applicable",
] as const
export type RequirementStatus = (typeof REQUIREMENT_STATUSES)[number]

export const EVIDENCE_RESULTS = ["pass", "fail", "skipped", "error"] as const
export type EvidenceResult = (typeof EVIDENCE_RESULTS)[number]

export type GateOutcome =
  | "verified_complete"
  | "incomplete"
  | "verification_failed"
  | "blocked"
  | "requires_manual_approval"

export interface Subject {
  id: string
  kind: SubjectKind
  /** goal ID, session ID, team task ID, or caller-chosen reference. */
  refID: string
  teamID?: string
  title: string
  objective: string
  /** Code-state fingerprint at last evaluation (git HEAD + diff hash). */
  fingerprint?: string
  createdAt: string
  updatedAt: string
}

export interface Requirement {
  id: string
  subjectID: string
  description: string
  category: Category
  method: Method
  mandatory: boolean
  /** Explicit user requirements are distinguishable from agent-inferred details. */
  source: "explicit" | "inferred"
  files: string[]
  dependsOn: string[]
  status: RequirementStatus
  /** Consecutive failing evidence count (repair-loop guard). */
  failCount: number
  createdAt: string
  updatedAt: string
}

export interface Evidence {
  id: string
  subjectID: string
  requirementID: string
  method: Method
  operation: string
  result: EvidenceResult
  exitCode?: number
  /** Redacted, truncated output summary — never raw logs. */
  outputSummary: string
  /** SHA-256 of the full (redacted) output, for equality/integrity checks. */
  outputHash: string
  sessionID?: string
  jobID?: string
  fingerprint?: string
  files: string[]
  stale: boolean
  createdAt: string
}

export interface GateResult {
  subjectID: string
  outcome: GateOutcome
  /** Human-readable, requirement-level reasons for the outcome. */
  reasons: string[]
  mandatoryTotal: number
  mandatoryPassed: number
  staleEvidence: number
  evaluatedAt: string
}

export interface VerifyLimits {
  maxRepairAttempts: number
  maxOutputChars: number
  maxRequirementsPerSubject: number
}

export const DEFAULT_LIMITS: VerifyLimits = {
  maxRepairAttempts: 3,
  maxOutputChars: 2_000,
  maxRequirementsPerSubject: 200,
}

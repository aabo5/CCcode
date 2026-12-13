/**
 * Domain types for the CCcode audit log and provenance model (Stage 6).
 */

export const DB_SCHEMA_VERSION = 1

export const AUDIT_CATEGORIES = [
  "auth",
  "permission",
  "execution",
  "team",
  "verification",
  "checkpoint",
  "model_policy",
  "retention",
  "system",
] as const
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number]

export type AuditDecision = "allow" | "deny" | "ask" | "approved" | "rejected" | "blocked" | "info" | "error"

export interface AuditRecordInput {
  category: AuditCategory
  action: string
  actor: string
  actorRole?: string
  sessionID?: string
  teamID?: string
  target?: string
  permission?: string
  decision?: AuditDecision
  result?: string
  reason?: string
  relatedID?: string
}

export interface AuditRecord extends Required<Omit<AuditRecordInput, "actorRole" | "sessionID" | "teamID" | "target" | "permission" | "result" | "reason" | "relatedID">> {
  id: string
  seq: number
  timestamp: string
  actorRole: string | null
  sessionID: string | null
  teamID: string | null
  target: string | null
  permission: string | null
  decision: AuditDecision
  result: string | null
  reason: string | null
  relatedID: string | null
  prevHash: string
  hash: string
}

export interface AuditQuery {
  category?: string
  action?: string
  actor?: string
  sessionID?: string
  teamID?: string
  since?: string
  until?: string
  limit?: number
}

export interface ChainVerification {
  ok: boolean
  checked: number
  firstBadSeq?: number
  reason?: string
}

/** Structured provenance for content crossing a trust boundary. */
export type TrustClass = "trusted" | "untrusted"

export type ProvenanceSource =
  | "system"
  | "developer"
  | "user"
  | "config"
  | "tool_output"
  | "external"
  | "agent"
  | "summary"
  | "evidence"
  | "checkpoint"

export interface Provenance {
  source: ProvenanceSource
  sourceID: string
  sessionID?: string
  teamID?: string
  agentID?: string
  toolName?: string
  ref?: string
  trust: TrustClass
  /** True when the content was summarized/transformed from an original. */
  transformed: boolean
  timestamp: string
}

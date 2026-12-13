/**
 * Retention planning (Stage 6): pure eligibility computation for safe,
 * authorized purge of operational records.
 *
 * A record is eligible only when ALL hold:
 *  - it is older than the retention window,
 *  - it is not referenced by anything active (active team/session/task,
 *    open recovery, pending gate),
 *  - its kind is purgeable (audit records themselves are never purged by
 *    this planner — they are the investigation record; purge *events* are
 *    appended to the audit log instead).
 *
 * The planner is pure: it takes candidate descriptors and returns the
 * eligible set plus per-record reasons, so dry-run and confirm share one
 * code path. Execution (deletion) is performed transactionally by the
 * owning stores and re-validates eligibility immediately before deleting.
 */

export type RetentionKind = "checkpoint_execution" | "team_message" | "verify_evidence_stale"

export interface RetentionCandidate {
  kind: RetentionKind
  id: string
  /** ISO timestamp of the record. */
  createdAt: string
  /** True when something active still references this record. */
  referenced: boolean
  /** True when the owning task/session/team is still active. */
  activeOwner: boolean
  detail?: string
}

export interface RetentionPlan {
  eligible: RetentionCandidate[]
  preserved: Array<{ candidate: RetentionCandidate; reason: string }>
  cutoff: string
}

export const DEFAULT_RETENTION_DAYS: Readonly<Record<RetentionKind, number>> = {
  checkpoint_execution: 90,
  team_message: 90,
  verify_evidence_stale: 90,
}

export function planRetention(
  candidates: readonly RetentionCandidate[],
  options: { now?: Date; retentionDays?: Partial<Record<RetentionKind, number>> } = {},
): RetentionPlan {
  const now = options.now ?? new Date()
  const days = { ...DEFAULT_RETENTION_DAYS, ...options.retentionDays }
  const eligible: RetentionCandidate[] = []
  const preserved: RetentionPlan["preserved"] = []
  let earliestCutoff: string | undefined
  for (const kind of Object.keys(days) as RetentionKind[]) {
    const cutoff = new Date(now.getTime() - days[kind] * 86_400_000).toISOString()
    if (earliestCutoff === undefined || cutoff < earliestCutoff) earliestCutoff = cutoff
  }
  for (const candidate of candidates) {
    const cutoff = new Date(now.getTime() - days[candidate.kind] * 86_400_000).toISOString()
    if (candidate.activeOwner) {
      preserved.push({ candidate, reason: "owning task/session/team is still active" })
      continue
    }
    if (candidate.referenced) {
      preserved.push({ candidate, reason: "referenced by active recovery, verification, or team state" })
      continue
    }
    if (candidate.createdAt >= cutoff) {
      preserved.push({ candidate, reason: `within ${days[candidate.kind]}-day retention window` })
      continue
    }
    eligible.push(candidate)
  }
  return { eligible, preserved, cutoff: earliestCutoff ?? now.toISOString() }
}

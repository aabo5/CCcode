export * as ModelPolicyRank from "./rank.js"

import type { Classification } from "./classify.js"
import { evaluateEligibility, refKey, type Eligibility, type PolicyModelInfo } from "./eligibility.js"
import { isAvailable, successRate, type HealthRecord } from "./health.js"

/**
 * Deterministic ranking over eligible models only. There are deliberately
 * no benchmark scores here: nothing is invented, and incomparable provider
 * claims are not treated as measurements. Ranking uses catalog capability
 * data (tools, context/output limits), the model's own observed health in
 * this installation, and promotion expiry — nothing else.
 */

export interface ModelRefLike {
  readonly providerID: string
  readonly id: string
  readonly variant?: string
}

export interface Candidate {
  readonly ref: ModelRefLike
  readonly model: PolicyModelInfo
  readonly eligibility: Eligibility
  readonly score: number
  readonly reasons: readonly string[]
}

export interface Rejected {
  readonly ref: ModelRefLike
  readonly state: string
  readonly reason: string
}

export interface RankOptions {
  readonly allow?: readonly string[]
  readonly deny?: readonly string[]
  readonly now?: number
}

export interface RankResult {
  readonly candidates: readonly Candidate[]
  readonly rejected: readonly Rejected[]
}

function matchesList(ref: ModelRefLike, list: readonly string[]): boolean {
  const key = refKey(ref.providerID, ref.id)
  return list.some((entry) => entry === key || entry === ref.providerID || entry === ref.id)
}

export function evaluateCatalog(
  models: readonly PolicyModelInfo[],
  classification: Classification,
  health: Readonly<Record<string, HealthRecord | undefined>>,
  options: RankOptions = {},
): RankResult {
  const now = options.now ?? Date.now()
  const candidates: Candidate[] = []
  const rejected: Rejected[] = []

  for (const model of models) {
    const ref: ModelRefLike = { providerID: model.providerID, id: model.id }
    const key = refKey(model.providerID, model.id)
    const eligibility = evaluateEligibility(model, now)
    if (!eligibility.eligible) {
      rejected.push({ ref, state: eligibility.state, reason: eligibility.reason })
      continue
    }
    if (options.deny && matchesList(ref, options.deny)) {
      rejected.push({ ref, state: "denied", reason: "denied by model policy configuration" })
      continue
    }
    if (options.allow && options.allow.length > 0 && !matchesList(ref, options.allow)) {
      rejected.push({ ref, state: "not_allowed", reason: "not in the configured model allowlist" })
      continue
    }
    if (classification.needsTools && model.capabilities?.tools !== true) {
      rejected.push({ ref, state: "no_tools", reason: "model does not advertise tool calling" })
      continue
    }
    const context = model.limit?.context
    if (context === undefined) {
      if (classification.requiredContext > 32_768) {
        rejected.push({ ref, state: "unknown_context", reason: "context window is unknown for a large-context task" })
        continue
      }
    } else if (context < classification.requiredContext) {
      rejected.push({
        ref,
        state: "context_too_small",
        reason: `context window ${context} is below the required ${classification.requiredContext}`,
      })
      continue
    }
    const record = health[key]
    const availability = isAvailable(record, now)
    if (!availability.available) {
      rejected.push({ ref, state: "unavailable_health", reason: availability.reason })
      continue
    }

    const reasons: string[] = [eligibility.reason]
    let score = 50
    if (context !== undefined) {
      const headroom = classification.requiredContext > 0 ? Math.max(0, (context - classification.requiredContext) / classification.requiredContext) : 0
      score += Math.min(20, headroom * 10)
      reasons.push(`context ${context} covers required ${classification.requiredContext}`)
    }
    const output = model.limit?.output ?? 0
    score += output >= 16_000 ? 10 : output >= 8_000 ? 6 : output >= 4_000 ? 3 : 0
    if (output > 0) reasons.push(`output limit ${output}`)
    if (classification.needsTools) {
      score += 5
      reasons.push("tool calling available")
    }
    const rate = successRate(record)
    if (rate !== undefined) {
      score += rate * 20
      reasons.push(`observed success rate ${Math.round(rate * 100)}% (${record?.successes ?? 0}/${(record?.successes ?? 0) + (record?.failures ?? 0)})`)
    } else {
      score += 8
      reasons.push("no observed requests yet")
    }
    if (record?.latencyMsEwma !== undefined) {
      score -= Math.min(10, record.latencyMsEwma / 2_000)
      reasons.push(`observed latency ~${Math.round(record.latencyMsEwma)}ms`)
    }
    if (record && record.consecutiveFailures > 0) score -= Math.min(10, record.consecutiveFailures * 2)
    if (eligibility.state === "promotional_free" && eligibility.promotionalUntil) {
      const days = (Date.parse(`${eligibility.promotionalUntil}T00:00:00Z`) - now) / 86_400_000
      if (days < 7) score -= 5
      reasons.push(`promotional free until ${eligibility.promotionalUntil}`)
    }
    candidates.push({ ref, model, eligibility, score: Math.round(score * 100) / 100, reasons })
  }

  candidates.sort((a, b) => b.score - a.score || refKey(a.ref.providerID, a.ref.id).localeCompare(refKey(b.ref.providerID, b.ref.id)))
  rejected.sort((a, b) => refKey(a.ref.providerID, a.ref.id).localeCompare(refKey(b.ref.providerID, b.ref.id)))
  return { candidates, rejected }
}

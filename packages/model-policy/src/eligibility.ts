export * as ModelPolicyEligibility from "./eligibility.js"

/**
 * Pure free-model eligibility over catalog pricing. A model is eligible only
 * when free status is supported by catalog pricing (every cost entry zero)
 * or by an active zero-factor promotion. Unknown pricing is ineligible, a
 * model name containing "free" proves nothing, and provider free-tier terms
 * that are not expressed in the catalog are treated as unproven.
 */

export interface RawCost {
  readonly input: number
  readonly output: number
  readonly cache: { readonly read: number; readonly write: number }
}

export interface PolicyModelInfo {
  readonly providerID: string
  readonly id: string
  readonly name?: string
  readonly cost: readonly RawCost[]
  readonly enabled?: boolean
  readonly status?: string
  readonly capabilities?: { readonly tools?: boolean }
  readonly limit?: { readonly context?: number; readonly output?: number; readonly input?: number }
  readonly experimental?: { readonly promotion?: { readonly factor: number; readonly until: string } }
}

export type EligibilityState =
  | "promotional_free"
  | "declared_free"
  | "paid"
  | "unknown_cost"
  | "disabled"
  | "deprecated"

export interface Eligibility {
  readonly eligible: boolean
  readonly state: EligibilityState
  readonly reason: string
  readonly promotionalUntil?: string
}

export function refKey(providerID: string, id: string): string {
  return `${providerID}/${id}`
}

export function costIsFree(cost: readonly RawCost[]): boolean {
  return cost.length > 0 && cost.every((entry) => entry.input === 0 && entry.output === 0 && entry.cache.read === 0 && entry.cache.write === 0)
}

function promotionExpiry(until: string): number | undefined {
  const time = Date.parse(`${until}T00:00:00Z`)
  return Number.isFinite(time) ? time : undefined
}

export function evaluateEligibility(model: PolicyModelInfo, now: number = Date.now()): Eligibility {
  if (model.enabled === false) return { eligible: false, state: "disabled", reason: "model is disabled in the catalog" }
  if (model.status === "deprecated")
    return { eligible: false, state: "deprecated", reason: "model is deprecated in the catalog" }

  const promotion = model.experimental?.promotion
  if (promotion && promotion.factor === 0) {
    const expiry = promotionExpiry(promotion.until)
    if (expiry !== undefined && now < expiry) {
      return {
        eligible: true,
        state: "promotional_free",
        reason: `promotional free until ${promotion.until}`,
        promotionalUntil: promotion.until,
      }
    }
    if (expiry === undefined) {
      return {
        eligible: false,
        state: "unknown_cost",
        reason: `promotional free period has an unparsable expiry (${promotion.until})`,
      }
    }
    // Expired zero-factor promotion: fall through to regular catalog pricing.
  }

  if (costIsFree(model.cost)) {
    return { eligible: true, state: "declared_free", reason: "catalog pricing is zero for every cost entry" }
  }
  if (model.cost.length === 0) {
    return { eligible: false, state: "unknown_cost", reason: "catalog pricing is unknown (no cost entries)" }
  }
  if (promotion && promotion.factor === 0) {
    return {
      eligible: false,
      state: "paid",
      reason: `promotional free period expired ${promotion.until}; regular catalog pricing is positive`,
    }
  }
  return { eligible: false, state: "paid", reason: "catalog pricing is positive" }
}

export function isEligible(model: PolicyModelInfo, now: number = Date.now()): boolean {
  return evaluateEligibility(model, now).eligible
}

/** Cost-only check used when no catalog entry is available (e.g. resolved hidden models). */
export function costEligible(cost: readonly RawCost[]): boolean {
  return costIsFree(cost)
}

export * as ModelPolicyHealth from "./health.js"

import type { FailureVerdict } from "./failure.js"

/**
 * Per-model health state (pure transitions; persistence lives in core).
 * Unknown quota is never treated as unlimited: failures move a model into
 * cooldown, repeated failures trip a circuit breaker with escalating
 * cooldowns, and only a success clears the consecutive-failure count.
 */

export type HealthState = "unknown" | "healthy" | "cooldown" | "exhausted" | "unavailable" | "paid_detected"

export interface HealthRecord {
  readonly successes: number
  readonly failures: number
  readonly consecutiveFailures: number
  readonly cooldownUntil?: number
  readonly lastError?: string
  readonly lastSuccessAt?: number
  readonly lastFailureAt?: number
  readonly latencyMsEwma?: number
  readonly verifiedAt?: number
  readonly paidDetectedAt?: number
}

export const emptyHealth: HealthRecord = { successes: 0, failures: 0, consecutiveFailures: 0 }

const COOLDOWN_CAP_MS = 15 * 60_000

export function healthState(record: HealthRecord | undefined, now: number): HealthState {
  if (!record) return "unknown"
  if (record.paidDetectedAt !== undefined) return "paid_detected"
  if (record.cooldownUntil !== undefined && record.cooldownUntil > now) {
    return record.lastError?.startsWith("quota") ? "exhausted" : "cooldown"
  }
  if (record.consecutiveFailures >= 3) return "unavailable"
  if (record.successes > 0) return "healthy"
  return "unknown"
}

export function isAvailable(record: HealthRecord | undefined, now: number): { available: boolean; reason: string } {
  const state = healthState(record, now)
  if (state === "paid_detected") return { available: false, reason: "model reported positive cost" }
  if (state === "cooldown" || state === "exhausted") {
    return { available: false, reason: `cooling down until ${new Date(record?.cooldownUntil ?? now).toISOString()}` }
  }
  if (state === "unavailable") return { available: false, reason: "circuit breaker open after repeated failures" }
  return { available: true, reason: state === "healthy" ? "healthy" : "no failure recorded" }
}

export function successRate(record: HealthRecord | undefined): number | undefined {
  if (!record) return undefined
  const total = record.successes + record.failures
  if (total === 0) return undefined
  return record.successes / total
}

export function recordSuccess(
  record: HealthRecord | undefined,
  now: number,
  latencyMs?: number,
): HealthRecord {
  const base = record ?? emptyHealth
  return {
    ...base,
    successes: base.successes + 1,
    consecutiveFailures: 0,
    cooldownUntil: undefined,
    lastSuccessAt: now,
    verifiedAt: now,
    latencyMsEwma:
      latencyMs === undefined
        ? base.latencyMsEwma
        : base.latencyMsEwma === undefined
          ? latencyMs
          : base.latencyMsEwma * 0.7 + latencyMs * 0.3,
  }
}

export function recordFailure(
  record: HealthRecord | undefined,
  verdict: FailureVerdict,
  now: number,
): HealthRecord {
  const base = record ?? emptyHealth
  const consecutive = base.consecutiveFailures + 1
  // Circuit breaker: from the third consecutive failure the cooldown escalates.
  const escalation = consecutive >= 3 ? Math.min(2 ** Math.min(consecutive - 3, 3), 8) : 1
  const cooldown = Math.min(verdict.cooldownMs * escalation, COOLDOWN_CAP_MS)
  return {
    ...base,
    failures: base.failures + 1,
    consecutiveFailures: consecutive,
    cooldownUntil: verdict.scope === "none" ? base.cooldownUntil : now + cooldown,
    lastError: `${verdict.kind}: ${verdict.reason}`,
    lastFailureAt: now,
  }
}

export function recordPaid(
  record: HealthRecord | undefined,
  now: number,
): HealthRecord {
  const base = record ?? emptyHealth
  return { ...base, paidDetectedAt: now, lastFailureAt: now, lastError: "paid: positive cost reported for a free-only model" }
}

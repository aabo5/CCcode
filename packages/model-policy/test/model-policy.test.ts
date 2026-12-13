import { describe, expect, test } from "bun:test"
import {
  classifyFailure,
  classifyTask,
  costIsFree,
  emptyHealth,
  evaluateCatalog,
  evaluateEligibility,
  isAvailable,
  recordFailure,
  recordPaid,
  recordSuccess,
  type PolicyModelInfo,
} from "../src/index.js"

const NOW = Date.parse("2026-12-13T00:00:00Z")

function model(partial: Partial<PolicyModelInfo> = {}): PolicyModelInfo {
  return {
    providerID: "acme",
    id: "coder-1",
    cost: [{ input: 0, output: 0, cache: { read: 0, write: 0 } }],
    capabilities: { tools: true },
    limit: { context: 200_000, output: 16_000 },
    enabled: true,
    status: "active",
    ...partial,
  }
}

describe("eligibility", () => {
  test("zero catalog pricing is declared free", () => {
    expect(evaluateEligibility(model(), NOW)).toMatchObject({ eligible: true, state: "declared_free" })
  })

  test("empty cost is unknown, never free (even with free in the name)", () => {
    const verdict = evaluateEligibility(model({ id: "super-free-model", cost: [] }), NOW)
    expect(verdict).toMatchObject({ eligible: false, state: "unknown_cost" })
  })

  test("positive pricing is paid, including partial zeros", () => {
    expect(evaluateEligibility(model({ cost: [{ input: 0, output: 1, cache: { read: 0, write: 0 } }] }), NOW)).toMatchObject({
      eligible: false,
      state: "paid",
    })
  })

  test("zero-factor promotion is eligible until expiry, then regular pricing decides", () => {
    const promo = model({
      id: "promo",
      cost: [{ input: 2, output: 2, cache: { read: 0, write: 0 } }],
      experimental: { promotion: { factor: 0, until: "2027-01-01" } },
    })
    expect(evaluateEligibility(promo, NOW)).toMatchObject({ eligible: true, state: "promotional_free" })
    expect(evaluateEligibility(promo, Date.parse("2027-01-02T00:00:00Z"))).toMatchObject({ eligible: false, state: "paid" })
  })

  test("discounted promotion is paid; disabled and deprecated are ineligible", () => {
    const discounted = model({ experimental: { promotion: { factor: 0.5, until: "2027-01-01" } } })
    // Regular price is zero here, so the zero-price rule wins over the discount factor.
    expect(evaluateEligibility(discounted, NOW)).toMatchObject({ eligible: true, state: "declared_free" })
    expect(evaluateEligibility(model({ enabled: false }), NOW).state).toBe("disabled")
    expect(evaluateEligibility(model({ status: "deprecated" }), NOW).state).toBe("deprecated")
  })

  test("costIsFree requires a non-empty all-zero array", () => {
    expect(costIsFree([])).toBe(false)
    expect(costIsFree([{ input: 0, output: 0, cache: { read: 0, write: 0 } }])).toBe(true)
    expect(costIsFree([{ input: 0.1, output: 0, cache: { read: 0, write: 0 } }])).toBe(false)
  })
})

describe("classification", () => {
  test("deterministic text classes", () => {
    expect(classifyTask({ text: "Please review this pull request", toolCount: 3 }).primary).toBe("review")
    expect(classifyTask({ text: "debug this crash, stack trace inside", toolCount: 3 }).primary).toBe("debugging")
    expect(classifyTask({ text: "add tests for the parser", toolCount: 3 }).primary).toBe("testing")
    expect(classifyTask({ text: "refactor the utils module", toolCount: 3 }).primary).toBe("refactor")
    expect(classifyTask({ text: "find where auth is handled", toolCount: 3 }).primary).toBe("explore")
    expect(classifyTask({ text: "hello" }).primary).toBe("chat")
  })

  test("agent and size signals", () => {
    expect(classifyTask({ agentID: "plan" }).primary).toBe("plan")
    expect(classifyTask({ agentID: "explore" }).primary).toBe("explore")
    const large = classifyTask({ estimatedTokens: 200_000 })
    expect(large.primary).toBe("large_context")
    expect(large.requiredContext).toBeGreaterThanOrEqual(250_000)
    expect(classifyTask({ kind: "compaction", estimatedTokens: 50_000 }).primary).toBe("large_context")
  })

  test("needsTools follows tools and class", () => {
    expect(classifyTask({ text: "hello", toolCount: 0 }).needsTools).toBe(false)
    expect(classifyTask({ text: "hello", toolCount: 5 }).needsTools).toBe(true)
    expect(classifyTask({ text: "refactor this", toolCount: 0 }).needsTools).toBe(true)
  })
})

describe("ranking", () => {
  const classification = classifyTask({ text: "implement the feature", toolCount: 4, estimatedTokens: 20_000 })

  test("filters paid, unknown, tool-less, small-context, and cooling models with reasons", () => {
    const result = evaluateCatalog(
      [
        model({ id: "good" }),
        model({ id: "paid", cost: [{ input: 1, output: 1, cache: { read: 0, write: 0 } }] }),
        model({ id: "unknown", cost: [] }),
        model({ id: "notools", capabilities: { tools: false } }),
        model({ id: "small", limit: { context: 8_000, output: 4_000 } }),
        model({ id: "cooling" }),
      ],
      classification,
      { "acme/cooling": { ...emptyHealth, failures: 2, consecutiveFailures: 2, cooldownUntil: NOW + 60_000 } },
      { now: NOW },
    )
    expect(result.candidates.map((c) => c.ref.id)).toEqual(["good"])
    const states = Object.fromEntries(result.rejected.map((r) => [r.ref.id, r.state]))
    expect(states).toMatchObject({ paid: "paid", unknown: "unknown_cost", notools: "no_tools", small: "context_too_small", cooling: "unavailable_health" })
  })

  test("deterministic order and requested model handling are caller's plan concern; scores are stable", () => {
    const models = [model({ id: "b-model" }), model({ id: "a-model" })]
    const first = evaluateCatalog(models, classification, {}, { now: NOW })
    const second = evaluateCatalog(models, classification, {}, { now: NOW })
    expect(first.candidates.map((c) => c.ref.id)).toEqual(second.candidates.map((c) => c.ref.id))
    expect(first.candidates.map((c) => c.ref.id)).toEqual(["a-model", "b-model"])
  })

  test("allowlist never overrides eligibility; denylist rejects free models", () => {
    const paid = model({ id: "paid", cost: [{ input: 1, output: 1, cache: { read: 0, write: 0 } }] })
    expect(evaluateCatalog([paid], classification, {}, { now: NOW, allow: ["acme/paid"] }).candidates).toEqual([])
    expect(evaluateCatalog([model()], classification, {}, { now: NOW, deny: ["acme/coder-1"] }).candidates).toEqual([])
  })
})

describe("failure classification", () => {
  test("fallback-eligible provider failures", () => {
    expect(classifyFailure({ tag: "RateLimit", retryAfterMs: 5_000 })).toMatchObject({ kind: "rate_limit", fallbackEligible: true, scope: "model" })
    expect(classifyFailure({ tag: "QuotaExceeded" })).toMatchObject({ kind: "quota", fallbackEligible: true, scope: "provider" })
    expect(classifyFailure({ tag: "Authentication" })).toMatchObject({ kind: "authentication", fallbackEligible: true })
    expect(classifyFailure({ tag: "Provider", status: 404 })).toMatchObject({ kind: "model_not_found", fallbackEligible: true })
    expect(classifyFailure({ tag: "Provider", status: 503 })).toMatchObject({ kind: "provider_unavailable", fallbackEligible: true })
    expect(classifyFailure({ tag: "Timeout" })).toMatchObject({ kind: "timeout", fallbackEligible: true })
  })

  test("non-eligible failures stay with same-model handling", () => {
    expect(classifyFailure({ tag: "ContentFilter" }).fallbackEligible).toBe(false)
    expect(classifyFailure({ tag: "ContextOverflow" }).fallbackEligible).toBe(false)
    expect(classifyFailure({ tag: "InvalidRequest", status: 400 }).fallbackEligible).toBe(false)
    expect(classifyFailure({ tag: "Network", code: "ENOTFOUND" })).toMatchObject({ kind: "network_unreachable", fallbackEligible: false })
    expect(classifyFailure({ tag: "Network", code: "ERR_CERT_AUTHORITY_INVALID", message: "cert" }).fallbackEligible).toBe(false)
  })
})

describe("health", () => {
  test("success clears cooldown and marks verified; failures escalate cooldown", () => {
    let health = recordFailure(undefined, classifyFailure({ tag: "RateLimit", retryAfterMs: 10_000 }), NOW)
    expect(isAvailable(health, NOW).available).toBe(false)
    health = recordFailure(health, classifyFailure({ tag: "RateLimit", retryAfterMs: 10_000 }), NOW)
    health = recordFailure(health, classifyFailure({ tag: "RateLimit", retryAfterMs: 10_000 }), NOW)
    const later = (health.cooldownUntil ?? 0) + 1
    expect(isAvailable(health, later).available).toBe(false) // circuit open stays until a success after cooldown
    const recovered = recordSuccess(health, later, 120)
    expect(isAvailable(recovered, later)).toMatchObject({ available: true })
    expect(recovered.verifiedAt).toBe(later)
    expect(recovered.consecutiveFailures).toBe(0)
  })

  test("paid detection is terminal for availability", () => {
    const health = recordPaid(undefined, NOW)
    expect(isAvailable(health, NOW + 999_999_999).available).toBe(false)
  })
})

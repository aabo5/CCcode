import { describe, expect } from "bun:test"
import { Effect } from "effect"
import { Database } from "@opencode/core/database/database"
import { KV } from "@opencode/core/kv"
import { ModelPolicy } from "@opencode/core/model-policy"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { classifyFailure, type PolicyModelInfo } from "@cccode/model-policy"
import { testEffect } from "./lib/effect"

const config: ModelPolicy.PolicyConfig = { freeOnly: true, maxFallbacks: 2, allow: [], deny: [] }
const it = testEffect(LayerNode.compile(LayerNode.group([KV.node, Database.node])))
const withPolicy = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.provide(ModelPolicy.layerWith(config)))

function info(partial: Partial<PolicyModelInfo> & Pick<PolicyModelInfo, "id">): PolicyModelInfo {
  return {
    providerID: "acme",
    cost: [{ input: 0, output: 0, cache: { read: 0, write: 0 } }],
    capabilities: { tools: true },
    limit: { context: 200_000, output: 16_000 },
    enabled: true,
    status: "active",
    ...partial,
  }
}

const freeA = info({ id: "free-a" })
const freeB = info({ id: "free-b" })
const paid = info({ id: "paid", cost: [{ input: 3, output: 3, cache: { read: 0, write: 0 } }] })
const unknown = info({ id: "mystery", cost: [] })
const catalog = () => Effect.succeed([paid, freeA, unknown, freeB])

const planInput = (requested: PolicyModelInfo) => ({
  sessionID: "ses_policy_test",
  kind: "primary",
  agent: "build",
  requested: { providerID: requested.providerID, id: requested.id },
  requestedInfo: requested,
  catalog,
  features: { toolCount: 4, estimatedTokens: 10_000 },
})

describe("ModelPolicy", () => {
  it.effect("configFromEnv: strict by default, CCCODE_ wins, explicit off only in dev/test", () =>
    Effect.sync(() => {
      expect(ModelPolicy.configFromEnv({}).freeOnly).toBe(true)
      // Test runs may opt out (baseline fixtures use fake models).
      expect(ModelPolicy.configFromEnv({ NODE_ENV: "test", CCCODE_FREE_ONLY: "0", OPENCODE_FREE_ONLY: "true" }).freeOnly).toBe(false)
      expect(ModelPolicy.configFromEnv({ NODE_ENV: "test", OPENCODE_FREE_ONLY: "false" }).freeOnly).toBe(false)
      // Dev/local channels may opt out; production channels cannot.
      expect(ModelPolicy.configFromEnv({ CCCODE_FREE_ONLY: "0" }, "local").freeOnly).toBe(false)
      expect(ModelPolicy.configFromEnv({ CCCODE_FREE_ONLY: "0" }, "dev").freeOnly).toBe(false)
      const production = ModelPolicy.configFromEnv({ NODE_ENV: "production", CCCODE_FREE_ONLY: "0" }, "prod")
      expect(production.freeOnly).toBe(true)
      expect(production.freeOnlyDisableIgnored).toBe(true)
      expect(ModelPolicy.configFromEnv({ CCCODE_FREE_ONLY: "0" }, "latest").freeOnly).toBe(true)
      expect(ModelPolicy.configFromEnv({ CCCODE_FREE_ONLY: "0" }, "unknown").freeOnly).toBe(true)
      expect(ModelPolicy.freeOnlyBypassAllowed({ NODE_ENV: "test" })).toBe(true)
      expect(ModelPolicy.freeOnlyBypassAllowed({}, "beta")).toBe(false)
      expect(ModelPolicy.configFromEnv({ CCCODE_MAX_FALLBACKS: "9" }).maxFallbacks).toBe(5)
      expect(ModelPolicy.configFromEnv({ CCCODE_MODEL_DENY: "acme/free-a, acme/free-b" }).deny).toEqual([
        "acme/free-a",
        "acme/free-b",
      ])
    }),
  )

  it.effect(
    "plan keeps an eligible requested model first, then advances on classified failures",
    withPolicy(
      Effect.gen(function* () {
        const policy = yield* ModelPolicy.Service
        const first = yield* policy.plan(planInput(freeA))
        expect(first.current?.ref.id).toBe("free-a")
        expect(first.candidates.map((c) => c.ref.id)).toContain("free-b")

        const advanced = yield* policy.advance({
          sessionID: "ses_policy_test",
          kind: "primary",
          failed: { providerID: "acme", id: "free-a" },
          failure: classifyFailure({ tag: "RateLimit", retryAfterMs: 1 }),
        })
        expect(advanced?.candidate.ref.id).toBe("free-b")

        // The next resolve in the same session continues at the advanced candidate.
        const continued = yield* policy.plan(planInput(freeA))
        expect(continued.current?.ref.id).toBe("free-b")

        // A successful turn resets the plan to the requested model.
        yield* policy.noteSuccess({ sessionID: "ses_policy_test", kind: "primary", ref: { providerID: "acme", id: "free-b" } })
        const reset = yield* policy.plan(planInput(freeA))
        expect(reset.current?.ref.id).toBe("free-a")
      }),
    ),
  )

  it.effect(
    "plan skips a paid requested model and never offers paid or unknown fallbacks",
    withPolicy(
      Effect.gen(function* () {
        const policy = yield* ModelPolicy.Service
        const plan = yield* policy.plan({ ...planInput(paid), sessionID: "ses_policy_paid" })
        expect(plan.current?.ref.id).toBe("free-a")
        expect(plan.requestedDisposition).toContain("skipped")
        expect(plan.candidates.map((c) => c.ref.id)).not.toContain("paid")
        expect(plan.candidates.map((c) => c.ref.id)).not.toContain("mystery")
      }),
    ),
  )

  it.effect(
    "advance refuses permanent failures and leaves the plan on the same model",
    withPolicy(
      Effect.gen(function* () {
        const policy = yield* ModelPolicy.Service
        const plan = yield* policy.plan({ ...planInput(freeA), sessionID: "ses_policy_perm" })
        const permanent = yield* policy.advance({
          sessionID: "ses_policy_perm",
          kind: "primary",
          failed: { providerID: "acme", id: "free-a" },
          failure: classifyFailure({ tag: "ContentFilter" }),
        })
        expect(permanent).toBeUndefined()
        const again = yield* policy.plan({ ...planInput(freeA), sessionID: "ses_policy_perm" })
        expect(again.current?.ref.id).toBe(plan.current?.ref.id)
      }),
    ),
  )

  it.effect(
    "canary blocks paid and unknown models, allows verified-free catalog entries",
    withPolicy(
      Effect.gen(function* () {
        const policy = yield* ModelPolicy.Service
        yield* policy.assertEligible({ ref: { providerID: "acme", id: "free-a" }, model: freeA })
        const paidError = yield* policy.assertEligible({ ref: { providerID: "acme", id: "paid" }, model: paid }).pipe(Effect.flip)
        expect(paidError.reason).toContain("positive")
        const unknownError = yield* policy
          .assertEligible({ ref: { providerID: "acme", id: "mystery" }, model: unknown })
          .pipe(Effect.flip)
        expect(unknownError.reason).toContain("unknown")
        const costOnly = yield* policy
          .assertEligible({ ref: { providerID: "acme", id: "paid" }, cost: paid.cost })
          .pipe(Effect.flip)
        expect(costOnly).toBeInstanceOf(ModelPolicy.BlockedError)
      }),
    ),
  )

  it.effect(
    "diagnostics separates eligible, rejected, and recorded health",
    withPolicy(
      Effect.gen(function* () {
        const policy = yield* ModelPolicy.Service
        yield* policy.recordFailure({
          ref: { providerID: "acme", id: "free-a" },
          failure: classifyFailure({ tag: "RateLimit", retryAfterMs: 60_000 }),
        })
        const diagnostics = yield* policy.diagnostics({ catalog, features: { toolCount: 2, estimatedTokens: 5_000 } })
        expect(diagnostics.config.freeOnly).toBe(true)
        expect(diagnostics.eligible.map((c) => c.ref.id)).not.toContain("free-a")
        expect(diagnostics.rejected.map((r) => r.ref.id)).toContain("paid")
        expect(diagnostics.health["acme/free-a"]?.failures).toBe(1)
      }),
    ),
  )
})

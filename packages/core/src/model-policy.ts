export * as ModelPolicy from "./model-policy.js"

import { makeLocationNode } from "@opencode/util/effect/app-node"
import { Context, Effect, Layer, Option, Schema } from "effect"
import {
  classifyTask,
  costEligible,
  emptyHealth,
  evaluateCatalog,
  evaluateEligibility,
  recordFailure as recordHealthFailure,
  recordPaid as recordHealthPaid,
  recordSuccess as recordHealthSuccess,
  refKey,
  type Candidate,
  type FailureVerdict,
  type HealthRecord,
  type PolicyModelInfo,
  type Rejected,
  type TaskFeatures,
} from "@cccode/model-policy"
import { envValue } from "@opencode/util/brand"
import { Global } from "@opencode/util/global"
import { App } from "./app.js"
import { recordAuditEffect } from "./audit-runtime.js"
import { KV } from "./kv.js"

/**
 * CCcode model policy service (Stage 2): free-model eligibility, ranking,
 * per-model health/quota state, context-preserving fallback plans, and the
 * paid-request canary. Pure logic lives in `@cccode/model-policy`; this
 * service owns persistence (KV), plan caching, config, and auditing.
 *
 * Health and audit state persist in the core KV table under
 * `cccode:model-policy:` keys (no new database or migration in Stage 2).
 * Plan order is rebuilt from the live catalog on first use per session/kind;
 * advancement happens only on classified, pre-output provider failures.
 */

export class BlockedError extends Schema.TaggedError<BlockedError>()("ModelPolicy.BlockedError", {
  providerID: Schema.String,
  modelID: Schema.String,
  reason: Schema.String,
}) {
  override get message() {
    return `Free-only policy blocked ${this.providerID}/${this.modelID}: ${this.reason}`
  }
}

export interface PolicyConfig {
  readonly freeOnly: boolean
  /** True when a `CCCODE_FREE_ONLY=0` disable attempt was ignored (production build). */
  readonly freeOnlyDisableIgnored?: boolean
  readonly maxFallbacks: number
  readonly allow: readonly string[]
  readonly deny: readonly string[]
}

/**
 * Disabling free-only enforcement is a development/test affordance only:
 * local/dev channels and test runs may opt out (baseline fixtures use fake
 * models), but production builds always enforce the paid-request canary,
 * whatever `CCCODE_FREE_ONLY` says.
 */
export function freeOnlyBypassAllowed(env: NodeJS.ProcessEnv = process.env, channel?: string): boolean {
  if (env.NODE_ENV === "test") return true
  const buildChannel = channel ?? envValue(env, "CHANNEL")
  return buildChannel === "local" || buildChannel === "dev"
}

const list = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)

export function configFromEnv(env: NodeJS.ProcessEnv = process.env, channel?: string): PolicyConfig {
  const disableRequested = ["0", "false", "off", "no"].includes((envValue(env, "FREE_ONLY") ?? "true").toLowerCase())
  const bypassAllowed = freeOnlyBypassAllowed(env, channel)
  const fallbacks = Number.parseInt(envValue(env, "MAX_FALLBACKS") ?? "2", 10)
  return {
    freeOnly: !(disableRequested && bypassAllowed),
    ...(disableRequested && !bypassAllowed ? { freeOnlyDisableIgnored: true } : {}),
    maxFallbacks: Number.isFinite(fallbacks) ? Math.min(5, Math.max(0, fallbacks)) : 2,
    allow: list(envValue(env, "MODEL_ALLOW")),
    deny: list(envValue(env, "MODEL_DENY")),
  }
}

export interface RefLike {
  readonly providerID: string
  readonly id: string
  readonly variant?: string
}

export interface PlanCandidate extends Candidate {
  readonly variant?: string
}

export interface PlanView {
  readonly candidates: readonly PlanCandidate[]
  readonly index: number
  readonly current: PlanCandidate | undefined
  readonly requestedDisposition: string
  readonly rejected: readonly Rejected[]
}

export interface Diagnostics {
  readonly config: PolicyConfig
  readonly eligible: readonly Candidate[]
  readonly rejected: readonly Rejected[]
  readonly health: Readonly<Record<string, HealthRecord>>
}

interface AuditEntry {
  readonly at: number
  readonly action: string
  readonly sessionID?: string
  readonly ref?: string
  readonly reason: string
}

interface InternalPlan {
  candidates: PlanCandidate[]
  index: number
  requestedKey: string
  createdAt: number
  rejected: readonly Rejected[]
}

const HEALTH_PREFIX = "cccode:model-policy:health:"
const AUDIT_KEY = "cccode:model-policy:audit"
const PLAN_TTL_MS = 15 * 60_000
const VERDICT_TTL_MS = 5 * 60_000

interface Interface {
  readonly config: () => Effect.Effect<PolicyConfig>
  readonly plan: (input: {
    readonly sessionID: string
    readonly kind: string
    readonly agent: string
    readonly requested: RefLike
    readonly requestedInfo: PolicyModelInfo
    readonly catalog: () => Effect.Effect<readonly PolicyModelInfo[]>
    readonly features?: TaskFeatures
  }) => Effect.Effect<PlanView>
  readonly advance: (input: {
    readonly sessionID: string
    readonly kind: string
    readonly failed: RefLike
    readonly failure: FailureVerdict
  }) => Effect.Effect<{ readonly candidate: PlanCandidate; readonly reason: string } | undefined>
  readonly recordFailure: (input: { readonly ref: RefLike; readonly failure: FailureVerdict }) => Effect.Effect<void>
  readonly noteSuccess: (input: {
    readonly sessionID: string
    readonly kind: string
    readonly ref: RefLike
    readonly latencyMs?: number
  }) => Effect.Effect<void>
  readonly assertEligible: (input: {
    readonly ref: RefLike
    readonly model?: PolicyModelInfo
    readonly cost?: PolicyModelInfo["cost"]
  }) => Effect.Effect<void, BlockedError>
  readonly diagnostics: (input: {
    readonly catalog: () => Effect.Effect<readonly PolicyModelInfo[]>
    readonly features?: TaskFeatures
  }) => Effect.Effect<Diagnostics>
}

export class Service extends Context.Service<Service, Interface>()("@opencode/ModelPolicy") {}

const make = (inputCfg: PolicyConfig) =>
  Effect.gen(function* () {
    // Production builds ignore any free-only disable, including one baked into
    // an explicit layer config: the canary cannot be switched off in release.
    const app = yield* Effect.serviceOption(App.Service)
    const channel = app._tag === "Some" ? app.value.channel : undefined
    const cfg: PolicyConfig =
      inputCfg.freeOnly === false && !freeOnlyBypassAllowed(process.env, channel)
        ? { ...inputCfg, freeOnly: true, freeOnlyDisableIgnored: true }
        : inputCfg
    if (cfg.freeOnlyDisableIgnored)
      yield* Effect.logWarning(
        "CCCODE_FREE_ONLY=0 ignored: free-only enforcement cannot be disabled in production builds",
        { channel: channel ?? "unknown" },
      )
    const kv = yield* KV.Service
    const globalSvc = Option.getOrUndefined(yield* Effect.serviceOption(Global.Service))
    const plans = new Map<string, InternalPlan>()
    const verdicts = new Map<string, { readonly eligible: boolean; readonly reason: string; readonly at: number }>()

    const healthKey = (ref: RefLike) => `${HEALTH_PREFIX}${refKey(ref.providerID, ref.id)}`

    const readHealth = Effect.fn("ModelPolicy.readHealth")(function* (key: string) {
      const value = yield* kv.get(key)
      if (value === undefined || typeof value !== "object" || value === null || Array.isArray(value)) return undefined
      const record = value as Partial<HealthRecord>
      return {
        successes: typeof record.successes === "number" ? record.successes : 0,
        failures: typeof record.failures === "number" ? record.failures : 0,
        consecutiveFailures: typeof record.consecutiveFailures === "number" ? record.consecutiveFailures : 0,
          ...(typeof record.cooldownUntil === "number" ? { cooldownUntil: record.cooldownUntil } : {}),
        ...(typeof record.lastError === "string" ? { lastError: record.lastError } : {}),
        ...(typeof record.lastSuccessAt === "number" ? { lastSuccessAt: record.lastSuccessAt } : {}),
        ...(typeof record.lastFailureAt === "number" ? { lastFailureAt: record.lastFailureAt } : {}),
        ...(typeof record.latencyMsEwma === "number" ? { latencyMsEwma: record.latencyMsEwma } : {}),
        ...(typeof record.verifiedAt === "number" ? { verifiedAt: record.verifiedAt } : {}),
        ...(typeof record.paidDetectedAt === "number" ? { paidDetectedAt: record.paidDetectedAt } : {}),
      } satisfies HealthRecord
    })

    const scanHealth = Effect.fn("ModelPolicy.scanHealth")(function* () {
      const collected: Record<string, HealthRecord> = {}
      let after: string | undefined
      for (;;) {
        const page = yield* kv.scan({ prefix: HEALTH_PREFIX, after, limit: 200 })
        for (const entry of page.entries) {
          const value = entry.value
          if (typeof value !== "object" || value === null || Array.isArray(value)) continue
          const record = value as Partial<HealthRecord>
          collected[entry.key.slice(HEALTH_PREFIX.length)] = {
            successes: typeof record.successes === "number" ? record.successes : 0,
            failures: typeof record.failures === "number" ? record.failures : 0,
            consecutiveFailures: typeof record.consecutiveFailures === "number" ? record.consecutiveFailures : 0,
            ...(typeof record.cooldownUntil === "number" ? { cooldownUntil: record.cooldownUntil } : {}),
            ...(typeof record.lastError === "string" ? { lastError: record.lastError } : {}),
            ...(typeof record.lastSuccessAt === "number" ? { lastSuccessAt: record.lastSuccessAt } : {}),
            ...(typeof record.lastFailureAt === "number" ? { lastFailureAt: record.lastFailureAt } : {}),
            ...(typeof record.latencyMsEwma === "number" ? { latencyMsEwma: record.latencyMsEwma } : {}),
            ...(typeof record.verifiedAt === "number" ? { verifiedAt: record.verifiedAt } : {}),
            ...(typeof record.paidDetectedAt === "number" ? { paidDetectedAt: record.paidDetectedAt } : {}),
          }
        }
        if (!page.next) break
        after = page.next
      }
      return collected
    })

    const audit = Effect.fn("ModelPolicy.audit")(function* (entry: AuditEntry) {
      yield* Effect.logInfo("model policy", entry)
      yield* Effect.gen(function* () {
        const current = yield* kv.get(AUDIT_KEY)
        const listCurrent = Array.isArray(current) ? (current as AuditEntry[]) : []
        yield* kv.set(AUDIT_KEY, [...listCurrent, entry].slice(-200) as never)
      }).pipe(Effect.ignore)
      // Stage 6: mirror consequential decisions into the hash-chained
      // audit log (best effort; KV audit above remains the fallback).
      if (globalSvc)
        yield* recordAuditEffect(globalSvc.state, {
          category: "model_policy",
          action: entry.action,
          actor: "model-policy",
          sessionID: entry.sessionID,
          target: entry.ref,
          reason: entry.reason,
          decision: entry.action === "canary_blocked" ? "blocked" : entry.action === "unavailable" ? "deny" : "info",
        })
    })

    const writeHealth = Effect.fn("ModelPolicy.writeHealth")(function* (ref: RefLike, record: HealthRecord) {
      yield* kv.set(healthKey(ref), record as never)
    })

    const rememberVerdict = (ref: RefLike, eligible: boolean, reason: string) => {
      verdicts.set(refKey(ref.providerID, ref.id), { eligible, reason, at: Date.now() })
    }

    const plan = Effect.fn("ModelPolicy.plan")(function* (input: {
      sessionID: string
      kind: string
      agent: string
      requested: RefLike
      requestedInfo: PolicyModelInfo
      catalog: () => Effect.Effect<readonly PolicyModelInfo[]>
      features?: TaskFeatures
    }) {
      const key = `${input.sessionID}:${input.kind}`
      const requestedKey = refKey(input.requested.providerID, input.requested.id)
      const cached = plans.get(key)
      if (cached && cached.requestedKey === requestedKey && Date.now() - cached.createdAt < PLAN_TTL_MS) {
        return {
          candidates: cached.candidates,
          index: cached.index,
          current: cached.candidates[cached.index],
          requestedDisposition: "reusing active fallback plan",
          rejected: cached.rejected,
        } satisfies PlanView
      }

      if (!cfg.freeOnly) {
        const candidate: PlanCandidate = {
          ref: input.requested,
          model: input.requestedInfo,
          eligibility: evaluateEligibility(input.requestedInfo),
          score: 0,
          reasons: ["free-only disabled by configuration"],
          ...(input.requested.variant === undefined ? {} : { variant: input.requested.variant }),
        }
        plans.set(key, { candidates: [candidate], index: 0, requestedKey, createdAt: Date.now(), rejected: [] })
        return { candidates: [candidate], index: 0, current: candidate, requestedDisposition: "free-only disabled; passthrough", rejected: [] } satisfies PlanView
      }

      const catalog = yield* input.catalog()
      const classification = classifyTask({
        kind: input.kind,
        agentID: input.agent,
        ...input.features,
      })
      const health = yield* scanHealth()
      const ranked = evaluateCatalog(catalog.length ? catalog : [input.requestedInfo], classification, health, {
        allow: cfg.allow,
        deny: cfg.deny,
        now: Date.now(),
      })
      for (const rejected of ranked.rejected) rememberVerdict(rejected.ref, false, rejected.reason)
      for (const candidate of ranked.candidates) rememberVerdict(candidate.ref, true, candidate.eligibility.reason)

      const requestedEntry = ranked.candidates.find((c) => refKey(c.ref.providerID, c.ref.id) === requestedKey)
      const ordered = requestedEntry
        ? [requestedEntry, ...ranked.candidates.filter((c) => refKey(c.ref.providerID, c.ref.id) !== requestedKey)]
        : ranked.candidates
      const candidates: PlanCandidate[] = ordered.slice(0, cfg.maxFallbacks + 1).map((candidate) => ({
        ...candidate,
        ...(refKey(candidate.ref.providerID, candidate.ref.id) === requestedKey && input.requested.variant !== undefined
          ? { variant: input.requested.variant }
          : {}),
      }))
      const requestedRejected = ranked.rejected.find((r) => refKey(r.ref.providerID, r.ref.id) === requestedKey)
      const disposition = requestedEntry
        ? "requested model is eligible and stays first"
        : requestedRejected
          ? `requested model skipped: ${requestedRejected.reason}`
          : "requested model not in catalog; using best eligible free model"
      const internal: InternalPlan = { candidates, index: 0, requestedKey, createdAt: Date.now(), rejected: ranked.rejected }
      plans.set(key, internal)
      yield* audit({
        at: Date.now(),
        action: candidates.length ? "selected" : "unavailable",
        sessionID: input.sessionID,
        ref: candidates[0] ? refKey(candidates[0].ref.providerID, candidates[0].ref.id) : requestedKey,
        reason: disposition,
      })
      return {
        candidates,
        index: 0,
        current: candidates[0],
        requestedDisposition: disposition,
        rejected: ranked.rejected,
      } satisfies PlanView
    })

    const recordFailure = Effect.fn("ModelPolicy.recordFailure")(function* (input: {
      ref: RefLike
      failure: FailureVerdict
    }) {
      const current = yield* readHealth(healthKey(input.ref))
      const next = recordHealthFailure(current ?? emptyHealth, input.failure, Date.now())
      yield* writeHealth(input.ref, next)
    })

    const advance = Effect.fn("ModelPolicy.advance")(function* (input: {
      sessionID: string
      kind: string
      failed: RefLike
      failure: FailureVerdict
    }) {
      yield* recordFailure({ ref: input.failed, failure: input.failure })
      if (!cfg.freeOnly || !input.failure.fallbackEligible) return undefined
      const key = `${input.sessionID}:${input.kind}`
      const plan = plans.get(key)
      if (!plan) return undefined
      const current = plan.candidates[plan.index]
      if (!current || refKey(current.ref.providerID, current.ref.id) !== refKey(input.failed.providerID, input.failed.id)) return undefined
      plan.index++
      const next = plan.candidates[plan.index]
      if (!next) {
        yield* audit({
          at: Date.now(),
          action: "fallback_exhausted",
          sessionID: input.sessionID,
          ref: refKey(input.failed.providerID, input.failed.id),
          reason: `${input.failure.reason}; no eligible fallback remains`,
        })
        return undefined
      }
      yield* audit({
        at: Date.now(),
        action: "fallback",
        sessionID: input.sessionID,
        ref: refKey(next.ref.providerID, next.ref.id),
        reason: `${input.failure.reason}; switched from ${refKey(input.failed.providerID, input.failed.id)}`,
      })
      return { candidate: next, reason: input.failure.reason }
    })

    const noteSuccess = Effect.fn("ModelPolicy.noteSuccess")(function* (input: {
      sessionID: string
      kind: string
      ref: RefLike
      latencyMs?: number
    }) {
      const current = yield* readHealth(healthKey(input.ref))
      yield* writeHealth(input.ref, recordHealthSuccess(current ?? emptyHealth, Date.now(), input.latencyMs))
      plans.delete(`${input.sessionID}:${input.kind}`)
    })

    const assertEligible = Effect.fn("ModelPolicy.assertEligible")(function* (input: {
      ref: RefLike
      model?: PolicyModelInfo
      cost?: PolicyModelInfo["cost"]
    }) {
      if (!cfg.freeOnly) return
      const key = refKey(input.ref.providerID, input.ref.id)
      const health = yield* readHealth(healthKey(input.ref))
      if (health?.paidDetectedAt !== undefined) {
        yield* audit({ at: Date.now(), action: "canary_blocked", ref: key, reason: "model previously reported positive cost" })
        return yield* new BlockedError({ providerID: input.ref.providerID, modelID: input.ref.id, reason: "model previously reported positive cost" })
      }
      let eligible: boolean
      let reason: string
      if (input.model) {
        const verdict = evaluateEligibility(input.model)
        eligible = verdict.eligible
        reason = verdict.reason
      } else if (input.cost) {
        eligible = costEligible(input.cost)
        reason = eligible ? "catalog pricing is zero" : "catalog pricing is positive or unknown"
      } else {
        const cachedVerdict = verdicts.get(key)
        if (cachedVerdict && Date.now() - cachedVerdict.at < VERDICT_TTL_MS) {
          eligible = cachedVerdict.eligible
          reason = cachedVerdict.reason
        } else {
          eligible = false
          reason = "eligibility could not be verified"
        }
      }
      rememberVerdict(input.ref, eligible, reason)
      if (!eligible) {
        yield* audit({ at: Date.now(), action: "canary_blocked", ref: key, reason })
        // Persist paid detection when the catalog positively prices the model.
        if (reason.includes("positive")) {
          const current = yield* readHealth(healthKey(input.ref))
          yield* writeHealth(input.ref, recordHealthPaid(current ?? emptyHealth, Date.now()))
        }
        return yield* new BlockedError({ providerID: input.ref.providerID, modelID: input.ref.id, reason })
      }
    })

    const diagnostics = Effect.fn("ModelPolicy.diagnostics")(function* (input: {
      catalog: () => Effect.Effect<readonly PolicyModelInfo[]>
      features?: TaskFeatures
    }) {
      const catalog = yield* input.catalog()
      const classification = classifyTask(input.features ?? {})
      const health = yield* scanHealth()
      const ranked = evaluateCatalog(catalog, classification, health, { allow: cfg.allow, deny: cfg.deny, now: Date.now() })
      return { config: cfg, eligible: ranked.candidates, rejected: ranked.rejected, health } satisfies Diagnostics
    })

    return Service.of({
      config: () => Effect.succeed(cfg),
      plan,
      advance,
      recordFailure,
      noteSuccess,
      assertEligible,
      diagnostics,
    })
  })

export const layer = Layer.effect(Service, make(configFromEnv()))

/** Test/embedding seam: build the service with an explicit config. */
export const layerWith = (cfg: PolicyConfig) => Layer.effect(Service, make(cfg))

export const node = makeLocationNode({
  service: Service,
  layer,
  deps: [KV.node],
})

export * as SessionRunnerModel from "./model.js"

import { makeLocationNode } from "@opencode/util/effect/app-node"
import type { LanguageModel } from "@opencode/ai/effect"
import { Model } from "@opencode/schema/model"
import { Context, Effect, Layer, Schema } from "effect"
import type { SessionRequestKind } from "@opencode/plugin/effect/session"
import { Agent } from "../../agent.js"
import { Identity } from "../../identity.js"
import { Integration } from "../../integration.js"
import { ModelResolver } from "../../model-resolver.js"
import { ModelPolicy } from "../../model-policy.js"
import type { TaskFeatures } from "@cccode/model-policy"
import { PluginHooks } from "../../plugin/hooks.js"
import { Provider } from "../../provider.js"
import { SessionSchema } from "../schema.js"
import { SessionStore } from "../store.js"

export class ModelNotSelectedError extends Schema.TaggedError<ModelNotSelectedError>()(
  "SessionRunnerModel.ModelNotSelectedError",
  { sessionID: SessionSchema.ID },
) {
  override get message() {
    return `No model is available for session ${this.sessionID}`
  }
}

export class ModelUnavailableError extends Schema.TaggedError<ModelUnavailableError>()(
  "SessionRunnerModel.ModelUnavailableError",
  { providerID: Provider.ID, modelID: Model.ID },
) {
  override get message() {
    if (this.providerID === "azure-cognitive-services")
      return `Model unavailable: ${this.providerID}/${this.modelID}. This provider has been deprecated; use azure/${this.modelID} instead.`
    if (this.providerID === "google-vertex-anthropic")
      return `Model unavailable: ${this.providerID}/${this.modelID}. This provider has been deprecated; use google-vertex/${this.modelID} instead.`
    return `Model unavailable: ${this.providerID}/${this.modelID}`
  }
}
export class FreeModelsUnavailableError extends Schema.TaggedError<FreeModelsUnavailableError>()(
  "SessionRunnerModel.FreeModelsUnavailableError",
  { sessionID: SessionSchema.ID, reasons: Schema.Array(Schema.String) },
) {
  override get message() {
    return `No eligible free model is available for session ${this.sessionID}: ${this.reasons.join("; ")}`
  }
}
export type Error = ModelNotSelectedError | ModelUnavailableError | FreeModelsUnavailableError | ModelPolicy.BlockedError | ModelResolver.Error
export type Resolved = ModelResolver.Resolved

const refKeyOf = (providerID: string, id: string) => `${providerID}/${id}`

export interface Interface {
  readonly select: (
    session: SessionSchema.Info,
    available: () => Effect.Effect<ReadonlyArray<Model.Info>>,
  ) => Effect.Effect<
    { readonly info: Model.Info; readonly variant: Model.VariantID | undefined },
    ModelNotSelectedError | ModelUnavailableError | Integration.AuthorizationError
  >
  /** Availability is sampled lazily for each explicitly selected model resolution. */
  readonly resolve: (
    session: SessionSchema.Info,
    available: () => Effect.Effect<ReadonlyArray<Model.Info>>,
    request: { readonly kind: SessionRequestKind; readonly agent: Agent.ID; readonly features?: TaskFeatures },
  ) => Effect.Effect<Resolved, Error>
}

export class Service extends Context.Service<Service, Interface>()("@opencode/SessionRunnerModel") {}

/** Builds a Resolved whose catalog identity mirrors the route model. Test or embedding seam. */
export const resolved = (
  model: LanguageModel,
  options: {
    readonly capabilities: Model.Capabilities
    readonly variant?: Model.VariantID
    readonly credentialID?: Resolved["credentialID"]
    readonly cost: Model.Info["cost"]
    readonly limit: Model.Info["limit"]
    readonly compaction?: Provider.Compaction
    readonly transport?: Provider.Transport
  },
): Resolved => ({
  model,
  ref: Model.Ref.make({
    id: Model.ID.make(model.id),
    providerID: Provider.ID.make(model.provider),
    ...(options.variant === undefined ? {} : { variant: options.variant }),
  }),
  credentialID: options.credentialID,
  capabilities: options.capabilities,
  cost: options.cost,
  limit: options.limit,
  compaction: options.compaction,
  transport: options.transport,
})

const layer = Layer.effect(
  Service,
  Effect.gen(function* () {
    const resolver = yield* ModelResolver.Service
    const agents = yield* Agent.Service
    const hooks = yield* PluginHooks.Service
    const store = yield* SessionStore.Service
    const providers = yield* Provider.Service
    const identities = yield* Identity.Service
    const policy = yield* ModelPolicy.Service
    // Location plugins populate and filter the catalog asynchronously during layer startup.
    const select = Effect.fn("SessionRunnerModel.select")(function* (
      session: SessionSchema.Info,
      available: () => Effect.Effect<ReadonlyArray<Model.Info>>,
    ) {
      const find = (ref: Model.Ref) =>
        available().pipe(
          Effect.map((models) => models.find((model) => model.providerID === ref.providerID && model.id === ref.id)),
        )
      if (session.model) {
        const info = yield* find(session.model)
        if (info) return { info, variant: session.model.variant }
        // A provider that uses an identity has no models while it is signed out, so it asks for the sign-in, as chat does.
        const named = (yield* providers.get(session.model.providerID))?.experimental?.identity
        if (named !== undefined)
          yield* identities.token(named).pipe(Effect.mapError((cause) => new Integration.AuthorizationError({ cause })))
        return yield* new ModelUnavailableError({ providerID: session.model.providerID, modelID: session.model.id })
      }
      const agent = (yield* agents.select(session.agent)).info?.model
      const preferred = agent && (yield* find(agent))
      if (preferred) return { info: preferred, variant: agent.variant }
      // The server default follows the latest Session used anywhere, so a Session without a model stays on the model
      // its last step ran on instead of moving to a newer default mid-conversation.
      const ran = yield* store.lastModel(session.id)
      const previous = ran && (yield* find(ran))
      if (previous) return { info: previous, variant: ran.variant }
      const info = yield* resolver.fallback()
      if (info) return { info, variant: undefined }
      return yield* new ModelNotSelectedError({ sessionID: session.id })
    })
    return Service.of({
      select,
      resolve: Effect.fn("SessionRunnerModel.resolve")(function* (session, available, request) {
        const selected = yield* select(session, available)
        const requestedRef = Model.Ref.make({
          providerID: selected.info.providerID,
          id: selected.info.id,
          ...(selected.variant === undefined ? {} : { variant: selected.variant }),
        })
        // The model policy owns ordering and the free-only canary. In strict
        // mode the plan starts at the requested model only when it is
        // eligible; otherwise it starts at the best eligible free model.
        // Every attempt re-resolves through here, so the canary below runs
        // before any request is built, on retries and fallbacks alike.
        const catalog = yield* available()
        const plan = yield* policy.plan({
          sessionID: session.id,
          kind: request.kind,
          agent: request.agent,
          requested: requestedRef,
          requestedInfo: selected.info,
          catalog: () => Effect.succeed(catalog),
          features: request.features,
        })
        const current = plan.current ?? plan.candidates[0]
        if (!current) {
          const reasons = plan.rejected.slice(0, 10).map((r) => `${r.ref.providerID}/${r.ref.id}: ${r.reason}`)
          if (plan.rejected.length > 10) reasons.push(`and ${plan.rejected.length - 10} more rejected models`)
          return yield* new FreeModelsUnavailableError({
            sessionID: session.id,
            reasons: reasons.length ? reasons : ["no free model is currently eligible"],
          })
        }
        const candidateVariant =
          current.variant !== undefined
            ? Model.VariantID.make(current.variant)
            : refKeyOf(current.ref.providerID, current.ref.id) === refKeyOf(requestedRef.providerID, requestedRef.id)
              ? selected.variant
              : undefined
        const ref = Model.Ref.make({
          providerID: Provider.ID.make(current.ref.providerID),
          id: Model.ID.make(current.ref.id),
          ...(candidateVariant === undefined ? {} : { variant: candidateVariant }),
        })
        const model = (yield* hooks.trigger("session", "experimental.model.resolve", {
          sessionID: session.id,
          agent: request.agent,
          kind: request.kind,
          model: ref,
        })).model
        const inPlan = plan.candidates.some(
          (c) => c.ref.providerID === model.providerID && c.ref.id === model.id,
        )
        // Same provider only, unless the hook picked another candidate already in the plan.
        if (model.providerID !== ref.providerID && !inPlan)
          return yield* new ModelUnavailableError({ providerID: model.providerID, modelID: model.id })
        const variant =
          model.providerID === ref.providerID && model.id === ref.id ? (model.variant ?? candidateVariant) : model.variant
        const hookedInfo = catalog.find((m) => m.providerID === model.providerID && m.id === model.id)
        if (hookedInfo) {
          yield* policy.assertEligible({ ref: model, model: hookedInfo })
          return yield* resolver.resolveModel(hookedInfo, variant)
        }
        const resolved = yield* resolver.resolve(model)
        if (!resolved) return yield* new ModelUnavailableError({ providerID: model.providerID, modelID: model.id })
        yield* policy.assertEligible({ ref: resolved.ref, cost: resolved.cost })
        return resolved
      }),
    })
  }),
)

export const node = makeLocationNode({
  service: Service,
  layer,
  deps: [ModelResolver.node, ModelPolicy.node, Agent.node, PluginHooks.node, SessionStore.node, Provider.node, Identity.node],
})

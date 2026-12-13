import { OpenCode } from "@opencode/client"
import { Service } from "@opencode/client/effect/service"
import { Effect, Option } from "effect"
import { EOL } from "node:os"
import { evaluateEligibility } from "@cccode/model-policy"
import { Commands } from "../commands"
import { Runtime } from "../../framework/runtime"
import { ServerConnection } from "../../services/server-connection"
import { waitForPlugins } from "../../services/plugin-startup"

export default Runtime.handler(
  Commands.commands.models,
  Effect.fn("cli.models")(function* (input) {
    const server = yield* ServerConnection.resolve()
    const client = OpenCode.make({
      baseUrl: server.endpoint.url,
      headers: Service.headers(server.endpoint),
    })
    yield* waitForPlugins(client, process.cwd())
    const response = yield* Effect.promise(() => client.model.list({ location: { directory: process.cwd() } }))
    const models = response.data

    const why = Option.getOrUndefined(input.why)
    if (why !== undefined) {
      const slash = why.indexOf("/")
      const providerID = slash > 0 ? why.slice(0, slash) : why
      const id = slash > 0 ? why.slice(slash + 1) : ""
      const model = models.find((item) => item.providerID === providerID && item.id === id)
      if (!model) return yield* Effect.fail(new Error(`Model not found: ${why}`))
      const verdict = evaluateEligibility(model)
      const promotion = model.experimental?.promotion
      const lines = [
        `${model.providerID}/${model.id} — ${verdict.state}`,
        `Eligibility: ${verdict.eligible ? "eligible" : "ineligible"} (${verdict.reason})`,
        `Tools: ${model.capabilities.tools ? "yes" : "no"} · Context: ${model.limit.context} · Output: ${model.limit.output}`,
        `Cost entries: ${model.cost.length}${model.cost.length ? ` (input ${model.cost.map((c) => c.input).join(", ")})` : ""}`,
        `Status: ${model.status} · Enabled: ${model.enabled}`,
        ...(promotion ? [`Promotion: factor ${promotion.factor} until ${promotion.until}`] : []),
        "Note: free-tier quotas and regional restrictions are provider terms, not catalog data; unknown quota is not unlimited.",
      ]
      process.stdout.write(lines.join(EOL) + EOL)
      return
    }

    const listed = input.free ? models.filter((model) => evaluateEligibility(model).eligible) : models
    const names = listed.map((model) => `${model.providerID}/${model.id}`).toSorted((a, b) => a.localeCompare(b))
    if (names.length > 0) process.stdout.write(names.join(EOL) + EOL)
  }),
)

import { EOL } from "node:os"
import { Effect } from "effect"
import { Commands } from "../../commands"
import { Runtime } from "../../../framework/runtime"
import { openAuditDatabase } from "./db"

export default Runtime.handler(
  Commands.commands.audit.commands.show,
  Effect.fn("cli.audit.show")(function* (input) {
    const store = yield* openAuditDatabase(true)
    if (!store) return yield* Effect.fail(new Error("No audit log yet."))
    try {
      const record = store.getByID(String(input.id)) ?? (/^\d+$/.test(String(input.id)) ? store.getBySeq(Number(input.id)) : null)
      if (!record) return yield* Effect.fail(new Error(`Audit event not found: ${input.id}`))
      process.stdout.write(JSON.stringify(record, null, 2) + EOL)
    } finally {
      store.close()
    }
  }),
)

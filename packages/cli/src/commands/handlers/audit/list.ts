import { Option } from "effect"
import { EOL } from "node:os"
import { Effect } from "effect"
import { Commands } from "../../commands"
import { Runtime } from "../../../framework/runtime"
import { openAuditDatabase } from "./db"

export default Runtime.handler(
  Commands.commands.audit.commands.list,
  Effect.fn("cli.audit.list")(function* (input) {
    const store = yield* openAuditDatabase(true)
    if (!store) {
      process.stdout.write(`No audit log yet.${EOL}`)
      return
    }
    try {
      const rows = store.query({
        category: Option.getOrUndefined(input.type),
        sessionID: Option.getOrUndefined(input.session),
        teamID: Option.getOrUndefined(input.team),
        actor: Option.getOrUndefined(input.actor),
        limit: Number.parseInt(Option.getOrUndefined(input.limit) ?? "", 10) || 50,
      })
      if (rows.length === 0) {
        process.stdout.write(`No audit events match.${EOL}`)
        return
      }
      const lines = rows.map(
        (r) =>
          `#${r.seq} ${r.timestamp} [${r.category}] ${r.action} actor=${r.actor}${r.sessionID ? ` session=${r.sessionID}` : ""}${r.teamID ? ` team=${r.teamID}` : ""} decision=${r.decision}${r.permission ? ` perm=${r.permission}` : ""}${r.result ? ` result=${r.result}` : ""}`,
      )
      process.stdout.write(lines.join(EOL) + EOL)
    } finally {
      store.close()
    }
  }),
)

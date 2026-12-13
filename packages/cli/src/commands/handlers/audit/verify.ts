import { EOL } from "node:os"
import { Effect } from "effect"
import { Commands } from "../../commands"
import { Runtime } from "../../../framework/runtime"
import { openAuditDatabase } from "./db"

export default Runtime.handler(
  Commands.commands.audit.commands.verify,
  Effect.fn("cli.audit.verify")(function* () {
    const store = yield* openAuditDatabase(true)
    if (!store) {
      process.stdout.write(`No audit log yet; nothing to verify.${EOL}`)
      return
    }
    try {
      const integrity = store.integrityCheck()
      const chain = store.verifyChain()
      process.stdout.write(`sqlite integrity: ${integrity}${EOL}hash chain: ${chain.ok ? `ok (${chain.checked} records)` : `BROKEN at seq ${chain.firstBadSeq}: ${chain.reason}`}${EOL}`)
      if (!chain.ok) process.exitCode = 1
    } finally {
      store.close()
    }
  }),
)

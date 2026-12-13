import { Global } from "@opencode/util/global"
import { EOL } from "node:os"
import { Effect } from "effect"
import { Commands } from "../../commands"
import { Runtime } from "../../../framework/runtime"
import { checkDatabase, listDatabases } from "./db"

export default Runtime.handler(
  Commands.commands.db.commands.check,
  Effect.fn("cli.db.check")(function* () {
    const global = yield* Global.Service
    const databases = listDatabases(global)
    const lines: string[] = []
    let failed = false
    for (const database of databases) {
      const status = yield* checkDatabase(database)
      if (!status.exists) {
        lines.push(`${status.name}: not created yet (${status.path})`)
        continue
      }
      if (status.error) {
        failed = true
        lines.push(`${status.name}: ERROR ${status.error}`)
        continue
      }
      const versionNote =
        status.expectedVersion !== undefined
          ? status.schemaVersion === status.expectedVersion
            ? `schema v${status.schemaVersion} (current)`
            : status.schemaVersion !== undefined && status.schemaVersion > status.expectedVersion
              ? `schema v${status.schemaVersion} NEWER than supported v${status.expectedVersion} — upgrade CCcode; do not delete this database`
              : `schema v${status.schemaVersion} (older than v${status.expectedVersion}; migrates on next open, with a pre-migration backup)`
          : `schema v${status.schemaVersion ?? "?"}`
      if (status.integrity !== "ok") failed = true
      lines.push(`${status.name}: integrity=${status.integrity} ${versionNote} (${status.path})`)
    }
    process.stdout.write(lines.join(EOL) + EOL)
    if (failed) process.exitCode = 1
  }),
)

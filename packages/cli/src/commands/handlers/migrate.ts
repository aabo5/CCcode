import { Effect } from "effect"
import { Global } from "@opencode/util/global"
import { Commands } from "../commands"
import { Runtime } from "../../framework/runtime"
import { migrateLegacy } from "../../services/migrate"

export default Runtime.handler(
  Commands.commands.migrate,
  Effect.fn("cli.migrate")(function* () {
    const global = yield* Global.Service
    process.stdout.write(
      "Copy-only migration from legacy OpenCode directories into CCcode directories.\n" +
        "Stop any running CCcode/OpenCode server first so databases are not copied mid-write.\n" +
        "Existing CCcode files are never overwritten, legacy auth.json files are skipped, and\n" +
        "provider credentials stored in the OpenCode database are imported when missing.\n" +
        "The original OpenCode data is left untouched.\n",
    )
    const result = yield* Effect.promise(() =>
      migrateLegacy({ config: global.config, data: global.data, state: global.state }),
    )
    for (const pair of result.pairs) {
      process.stdout.write(
        `${pair.kind}: ${pair.from} -> ${pair.to} (copied ${pair.copied}, already present ${pair.skippedExisting}` +
          `${pair.skippedAuth ? `, auth skipped ${pair.skippedAuth}` : ""}` +
          `${pair.skippedSymlink ? `, symlinks skipped ${pair.skippedSymlink}` : ""})\n`,
      )
    }
    for (const skipped of result.skippedPairs) {
      process.stdout.write(`${skipped.kind}: skipped (${skipped.reason})\n`)
    }
    process.stdout.write(
      `Done: copied ${result.copied} file(s)` +
        `${result.credentials ? `, imported ${result.credentials} credential(s) from the legacy OpenCode database` : ""}` +
        `; original OpenCode data was not modified.\n`,
    )
    if (result.errors.length) {
      for (const error of result.errors) process.stdout.write(`error: ${error.file}: ${error.message}\n`)
      return yield* Effect.fail(
        new Error(`Migration incomplete: ${result.errors.length} file(s) failed. Re-run cccode migrate to resume.`),
      )
    }
  }),
)

import { backupSqliteDatabase, defaultBackupDir } from "@cccode/audit"
import { Global } from "@opencode/util/global"
import { EOL } from "node:os"
import { Effect } from "effect"
import { existsSync } from "node:fs"
import { Commands } from "../../commands"
import { Runtime } from "../../../framework/runtime"
import { checkDatabase, listDatabases } from "./db"

export default Runtime.handler(
  Commands.commands.db.commands.backup,
  Effect.fn("cli.db.backup")(function* () {
    const global = yield* Global.Service
    const lines: string[] = []
    for (const database of listDatabases(global)) {
      if (!existsSync(database.path)) {
        lines.push(`${database.name}: skipped (not created yet)`)
        continue
      }
      const status = yield* checkDatabase(database)
      const target = yield* Effect.promise(() =>
        backupSqliteDatabase(database.path, defaultBackupDir(database.path), status.schemaVersion ?? 0),
      )
      lines.push(`${database.name}: backed up to ${target}`)
    }
    process.stdout.write(lines.join(EOL) + EOL)
  }),
)

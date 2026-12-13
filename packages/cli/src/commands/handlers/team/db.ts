import { TeamStore } from "@cccode/team"
import { Global } from "@opencode/util/global"
import { Effect } from "effect"
import { existsSync } from "node:fs"
import path from "node:path"

/** Open the local team database read-only for inspection commands. */
export const openTeamDatabase = Effect.gen(function* () {
  const global = yield* Global.Service
  const databasePath = process.env.CCCODE_TEAM_DB ?? path.join(global.state, "cccode", "team.db")
  if (!existsSync(databasePath)) return undefined
  return yield* Effect.promise(() => TeamStore.open(databasePath, { readOnly: true }))
})

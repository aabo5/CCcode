import { EOL } from "node:os"
import { Effect } from "effect"
import { Commands } from "../../commands"
import { Runtime } from "../../../framework/runtime"
import { openTeamDatabase } from "./db"

export default Runtime.handler(
  Commands.commands.team.commands.list,
  Effect.fn("cli.team.list")(function* () {
    const store = yield* openTeamDatabase
    if (!store) {
      process.stdout.write(`No teams yet. Create one from a CCcode session with the team_create tool.${EOL}`)
      return
    }
    try {
      const teams = store.listTeams()
      if (teams.length === 0) {
        process.stdout.write(`No teams yet.${EOL}`)
        return
      }
      const lines = teams.map((team) => {
        const members = store.listMembers(team.id)
        const tasks = store.listTasks(team.id)
        const open = tasks.filter((t) => !["completed", "cancelled"].includes(t.status)).length
        return `${team.id}  ${team.name}  [${team.status}]  members=${members.length} tasks=${tasks.length} open=${open}  updated=${team.updatedAt}`
      })
      process.stdout.write(lines.join(EOL) + EOL)
    } finally {
      store.close()
    }
  }),
)

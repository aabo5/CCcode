import { Option } from "effect"
import { EOL } from "node:os"
import { Effect } from "effect"
import { LEAD_NAME } from "@cccode/team"
import { Commands } from "../../commands"
import { Runtime } from "../../../framework/runtime"
import { openTeamDatabase } from "./db"

export default Runtime.handler(
  Commands.commands.team.commands.status,
  Effect.fn("cli.team.status")(function* (input) {
    const store = yield* openTeamDatabase
    if (!store) return yield* Effect.fail(new Error("No team database found; no teams have been created yet."))
    try {
      const requested = Option.getOrUndefined(input.team)
      const team =
        (requested ? store.getTeam(requested) : undefined) ??
        store.listTeams({ activeOnly: true }).at(-1) ??
        store.listTeams().at(-1)
      if (!team)
        return yield* Effect.fail(
          new Error(requested ? `Team not found: ${requested}` : "No teams yet. Create one with team_create."),
        )
      const members = store.listMembers(team.id)
      const tasks = store.listTasks(team.id)
      const proposals = store.listProposals(team.id)
      const lines = [
        `Team ${team.name} (${team.id})`,
        `Status: ${team.status}  Lead session: ${team.leadSessionID}  Project: ${team.projectDirectory}`,
        ...(team.recoveryNote ? [`Recovery: ${team.recoveryNote}`] : []),
        "",
        "Members:",
        ...members.map(
          (m) =>
            `  ${m.name} (${m.role}/${m.agent}) ${m.status}/${m.executionStatus}${m.worktreeBranch ? `  branch=${m.worktreeBranch}` : ""}${m.currentTaskID ? `  task=${m.currentTaskID}` : ""}${m.recoveryNote ? `  recovery=${m.recoveryNote}` : ""}`,
        ),
        "",
        "Tasks:",
        ...tasks.map(
          (t) =>
            `  [${t.status}] ${t.title}${t.assignee ? ` (@${t.assignee})` : ""}${t.dependsOn.length ? `  deps=${t.dependsOn.join(",")}` : ""}${t.error ? `  error=${t.error}` : ""}`,
        ),
        "",
        `Unread messages for lead: ${store.countUnread(team.id, LEAD_NAME)}`,
        ...(proposals.length
          ? ["", "Integration proposals:", ...proposals.map((p) => `  ${p.id} ${p.memberName} ${p.branch} [${p.status}]`)]
          : []),
      ]
      process.stdout.write(lines.join(EOL) + EOL)
    } finally {
      store.close()
    }
  }),
)

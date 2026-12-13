import { Plugin } from "@opencode/plugin/tui"
import { TeamStore, type IntegrationProposal, type Member, type Team, type TeamTask } from "@cccode/team"
import { Global } from "@opencode/util/global"
import { existsSync } from "node:fs"
import path from "node:path"
import { createResource, createSignal, For, Show } from "solid-js"
import { useTheme } from "../../context/theme"

interface TeamView {
  team: Team
  members: Member[]
  tasks: TeamTask[]
  proposals: IntegrationProposal[]
}

async function loadTeams(): Promise<TeamView[]> {
  const databasePath = process.env.CCCODE_TEAM_DB ?? path.join(Global.Path.state, "cccode", "team.db")
  if (!existsSync(databasePath)) return []
  const store = await TeamStore.open(databasePath, { readOnly: true })
  try {
    return store.listTeams().map((team) => ({
      team,
      members: store.listMembers(team.id),
      tasks: store.listTasks(team.id),
      proposals: store.listProposals(team.id),
    }))
  } finally {
    store.close()
  }
}

function TeamPage(props: { context: Plugin.Context; onClose: () => void }) {
  const theme = useTheme()
  const [result] = createResource(loadTeams)
  props.context.keymap.layer(() => ({
    commands: [{ bind: "escape", title: "back", run: props.onClose }],
  }))

  const statusColor = (status: string) => {
    if (status === "failed" || status === "blocked" || status === "error") return theme.text.feedback.error.base
    if (status === "needs_approval") return theme.text.feedback.warning?.base ?? theme.text.muted
    if (status === "completed") return theme.text.feedback.success?.base ?? theme.text.muted
    return theme.text.muted
  }

  return (
    <box width="100%" height="100%" backgroundColor={theme.background.base}>
      <scrollbox flexGrow={1} contentOptions={{ paddingTop: 1, paddingBottom: 1, paddingLeft: 2, paddingRight: 2 }}>
        <box flexDirection="column" gap={1}>
          <text fg={theme.text.base}>Agent teams</text>
          <Show
            when={!result.error}
            fallback={<text fg={theme.text.feedback.error.base}>Could not load teams. Reopen /team to try again.</text>}
          >
            <Show when={result()} fallback={<text fg={theme.text.muted}>Loading teams…</text>}>
              {(teams) => (
                <Show
                  when={teams().length > 0}
                  fallback={
                    <text fg={theme.text.muted}>
                      No teams yet. Ask the lead agent to create one with team_create, or run `cccode team list` in a terminal.
                    </text>
                  }
                >
                  <For each={teams()}>
                    {(view) => (
                      <box flexDirection="column" gap={0}>
                        <text>
                          <span style={{ fg: theme.text.base }}>{view.team.name}</span>
                          <span style={{ fg: statusColor(view.team.status) }}> [{view.team.status}]</span>
                          <span style={{ fg: theme.text.muted }}> {view.team.id}</span>
                        </text>
                        <Show when={view.team.recoveryNote}>
                          <text fg={theme.text.feedback.warning?.base ?? theme.text.muted}>{view.team.recoveryNote}</text>
                        </Show>
                        <For each={view.members}>
                          {(member) => (
                            <text>
                              <span style={{ fg: theme.text.muted }}>  {member.name} </span>
                              <span style={{ fg: theme.text.base }}>
                                {member.role}/{member.agent} {member.status}/{member.executionStatus}
                              </span>
                              <Show when={member.worktreeBranch}>
                                <span style={{ fg: theme.text.muted }}> {member.worktreeBranch}</span>
                              </Show>
                              <Show when={member.currentTaskID}>
                                <span style={{ fg: theme.text.muted }}> task={member.currentTaskID}</span>
                              </Show>
                              <Show when={member.recoveryNote}>
                                <span style={{ fg: theme.text.feedback.error.base }}> {member.recoveryNote}</span>
                              </Show>
                            </text>
                          )}
                        </For>
                        <For each={view.tasks}>
                          {(task) => (
                            <text>
                              <span style={{ fg: statusColor(task.status) }}>  [{task.status}] </span>
                              <span style={{ fg: theme.text.base }}>{task.title}</span>
                              <Show when={task.assignee}>
                                <span style={{ fg: theme.text.muted }}> @{task.assignee}</span>
                              </Show>
                              <Show when={task.dependsOn.length > 0}>
                                <span style={{ fg: theme.text.muted }}> deps={task.dependsOn.join(",")}</span>
                              </Show>
                              <Show when={task.error}>
                                <span style={{ fg: theme.text.feedback.error.base }}> {task.error}</span>
                              </Show>
                            </text>
                          )}
                        </For>
                        <For each={view.proposals}>
                          {(proposal) => (
                            <text fg={theme.text.muted}>
                              {"  "}integration {proposal.memberName} {proposal.branch} [{proposal.status}]
                            </text>
                          )}
                        </For>
                      </box>
                    )}
                  </For>
                </Show>
              )}
            </Show>
          </Show>
          <text fg={theme.text.muted}>escape to go back · data is read live from the local team database when this page opens</text>
        </box>
      </scrollbox>
    </box>
  )
}

export default Plugin.define({
  id: "cccode.team",
  setup(context) {
    const [previous, setPrevious] = createSignal({ ...context.ui.router.current() })
    context.ui.router.register({
      name: "team",
      render: () => <TeamPage context={context} onClose={() => context.ui.router.navigate(previous())} />,
    })
    context.ui.slot({
      append: "app",
      render() {
        context.keymap.layer(() => ({
          mode: "global",
          commands: [
            {
              id: "team.open",
              title: "Agent teams",
              group: "System",
              slash: { name: "team" },
              palette: true,
              run() {
                const current = context.ui.router.current()
                if (current.type === "plugin" && current.name === "team") return
                setPrevious({ ...current })
                context.ui.dialog.clear()
                context.ui.router.navigate({ type: "plugin", name: "team" })
              },
            },
          ],
        }))
        return null
      },
    })
  },
})

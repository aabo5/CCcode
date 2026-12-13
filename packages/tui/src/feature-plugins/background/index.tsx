import { Plugin } from "@opencode/plugin/tui"
import { createEffect, createMemo, createSignal, For, Index, Show } from "solid-js"
import { visibleTasks, type BackgroundTask } from "./background-tasks"
import { durationLabel } from "./task-labels"
import { rememberExitedShells, type ExitedShells } from "./exited-shells"
import { openShellPanel, ShellPanel } from "./shell-panel"
import { TaskList } from "./task-list"
import { TaskRow } from "./task-row"
import { SubagentDetails } from "./subagent-details"
import { useClock } from "./use-clock"
import { useSessionTasks } from "./use-session-tasks"

/**
 * Native background-task experience (Stage 5), adapted from
 * opencode-background-tasks (MIT, Copyright 2026 PrismKitty): derivation
 * of shell/subagent tasks from session messages + finish notices, live
 * status from the existing data layer (event-driven, no polling except
 * shell-output paging while that panel is open), sidebar list, shell
 * output panel, plus a cross-session /background page.
 */

function RootTasks(props: { context: Plugin.Context; sessionID: string; title: string; exitedShells: ExitedShells }) {
  const { context } = props
  const theme = context.theme
  const now = useClock()
  const session = useSessionTasks(context, () => props.sessionID, props.exitedShells)
  const tasks = createMemo(() => visibleTasks(session.tasks(), now()))
  const jobs = createMemo(() => context.data.job.list(props.sessionID))

  const openTask = (task: BackgroundTask) => {
    if (task.kind === "subagent") {
      context.ui.router.navigate({ type: "session", sessionID: task.id })
      return
    }
    context.ui.router.navigate({ type: "session", sessionID: props.sessionID })
  }

  return (
    <Show when={tasks().length > 0 || jobs().length > 0}>
      <box flexDirection="column" gap={0}>
        <text fg={theme.text.base}>
          <b>{props.title}</b> <span style={{ fg: theme.text.muted }}>({props.sessionID})</span>
        </text>
        <Index each={tasks()}>
          {(task) => (
            <TaskRow context={context} task={task()} now={now()} onOpen={() => openTask(task())}>
              <Show when={task().kind === "subagent"}>
                <SubagentDetails context={context} task={task()} location={session.location()} />
              </Show>
            </TaskRow>
          )}
        </Index>
        <For each={jobs()}>
          {(job) => {
            const progress =
              job.progress?.progress !== undefined && job.progress?.total !== undefined
                ? ` ${job.progress.progress}/${job.progress.total}`
                : job.progress?.message
                  ? ` ${job.progress.message}`
                  : ""
            const failed = job.status === "error" || job.status === "cancelled"
            return (
              <text wrapMode="none">
                <span style={{ fg: failed ? theme.text.feedback.error.base : theme.text.muted }}>
                  [{job.status}]{" "}
                </span>
                <span style={{ fg: theme.text.base }}>
                  {job.kind}: {job.title ?? job.id}
                  {progress}
                </span>
                <span style={{ fg: theme.text.muted }}> {durationLabel((job.time.completed ?? now()) - job.time.started)}</span>
              </text>
            )
          }}
        </For>
      </box>
    </Show>
  )
}

function BackgroundPage(props: { context: Plugin.Context; onClose: () => void; exitedShells: ExitedShells }) {
  const { context } = props
  const theme = context.theme
  const roots = createMemo(() => context.data.session.list().filter((session) => !session.parentID))

  createEffect(() => {
    for (const root of roots()) {
      void context.data.session.sync(root.id)
      void context.data.session.message.sync(root.id)
    }
  })

  context.keymap.layer(() => ({
    commands: [{ bind: "escape", title: "back", run: props.onClose }],
  }))

  return (
    <box width="100%" height="100%" backgroundColor={theme.background.base}>
      <scrollbox flexGrow={1} contentOptions={{ paddingTop: 1, paddingBottom: 1, paddingLeft: 2, paddingRight: 2 }}>
        <box flexDirection="column" gap={1}>
          <text fg={theme.text.base}>
            <b>Background tasks</b>
          </text>
          <Show
            when={roots().length > 0}
            fallback={<text fg={theme.text.muted}>No sessions yet. Running shells and subagents will appear here.</text>}
          >
            <For each={roots()}>
              {(root) => (
                <RootTasks
                  context={context}
                  sessionID={root.id}
                  title={root.title || "Session"}
                  exitedShells={props.exitedShells}
                />
              )}
            </For>
          </Show>
          <text fg={theme.text.muted}>Click a subagent to open its session; click a shell to open its owning session and output panel.</text>
        </box>
      </scrollbox>
    </box>
  )
}

export default Plugin.define({
  id: "cccode.background",
  setup(context) {
    const exitedShells = rememberExitedShells(context)
    const [previous, setPrevious] = createSignal({ ...context.ui.router.current() })
    context.ui.router.register({
      name: "background",
      render: () => (
        <BackgroundPage context={context} exitedShells={exitedShells} onClose={() => context.ui.router.navigate(previous())} />
      ),
    })
    context.ui.slot({
      append: "sidebar.content",
      render: (slot) => <TaskList context={context} sessionID={slot.sessionID} exitedShells={exitedShells} />,
    })
    context.ui.slot({
      append: "session.panel",
      render: (panel) => <ShellPanel context={context} panel={panel} exitedShells={exitedShells} />,
    })
    context.ui.slot({
      append: "app",
      render() {
        context.keymap.layer(() => ({
          mode: "global",
          commands: [
            {
              id: "background.tasks.open",
              title: "Background tasks",
              group: "System",
              slash: { name: "background" },
              palette: true,
              run() {
                const current = context.ui.router.current()
                if (current.type === "plugin" && current.name === "background") return
                setPrevious({ ...current })
                context.ui.dialog.clear()
                context.ui.router.navigate({ type: "plugin", name: "background" })
              },
            },
            {
              id: "background.shell.open",
              title: "Open shell output panel",
              group: "System",
              palette: true,
              run() {
                const current = context.ui.router.current()
                if (current.type !== "session") return
                const location = context.data.session.get(current.sessionID)?.location
                const shell = context.data.shell.list(location).find((candidate) => candidate.status === "running") ??
                  context.data.shell.list(location)[0]
                if (shell) openShellPanel(context, shell.id)
              },
            },
          ],
        }))
        return null
      },
    })
  },
})

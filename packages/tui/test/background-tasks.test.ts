import { describe, expect, test } from "bun:test"
import { backgroundTasks, visibleTasks, elapsedMilliseconds } from "../src/feature-plugins/background/background-tasks"
import { readableOutput, appendedOutput } from "../src/feature-plugins/background/shell-output"
import { currentStep } from "../src/feature-plugins/background/subagent-step"
import type { SessionMessageInfo } from "@opencode/client"

function shellLaunch(id: string, command: string, ran: number): SessionMessageInfo {
  return {
    id: `msg_${id}`,
    type: "assistant",
    time: { created: ran, completed: ran + 100 },
    content: [
      {
        type: "tool",
        name: "shell",
        time: { created: ran, ran },
        state: {
          status: "completed",
          input: { command },
          output: "backgrounded",
          metadata: { status: "running", shellID: id },
          time: { start: ran, end: ran + 100 },
        },
      },
    ],
  } as unknown as SessionMessageInfo
}

function finishNotice(shellID: string, created: number, exit = 0): SessionMessageInfo {
  return {
    id: `msg_notice_${shellID}`,
    type: "synthetic",
    time: { created },
    metadata: { source: "shell", shellID, state: "completed", exit },
    content: [],
  } as unknown as SessionMessageInfo
}

describe("background task derivation", () => {
  test("running shells are derived from launch records with live status", () => {
    const messages = [shellLaunch("sh_1", "npm test", 1_000)]
    const tasks = backgroundTasks(messages, () => ({ state: "running" }))
    expect(tasks).toHaveLength(1)
    expect(tasks[0]).toMatchObject({ kind: "shell", id: "sh_1", label: "npm test", state: "running" })
    expect(elapsedMilliseconds(tasks[0]!, 6_000)).toBe(5_000)
  })

  test("finish notices resolve tasks the live record still calls running", () => {
    const messages = [shellLaunch("sh_1", "npm test", 1_000), finishNotice("sh_1", 5_000)]
    const tasks = backgroundTasks(messages, () => ({ state: "running" }))
    expect(tasks[0]).toMatchObject({ state: "succeeded", finishedAt: 5_000 })
    expect(visibleTasks(tasks, 6_000)).toHaveLength(1)
    expect(visibleTasks(tasks, 20_000)).toHaveLength(0)
  })

  test("failed exits surface as failed, and unknown tasks are dropped", () => {
    const messages = [shellLaunch("sh_1", "make", 0), finishNotice("sh_1", 2_000, 2)]
    const tasks = backgroundTasks(messages, () => undefined)
    expect(tasks[0]?.state).toBe("failed")
    expect(backgroundTasks([shellLaunch("sh_2", "x", 0)], () => undefined)).toEqual([])
  })

  test("subagent step derivation reports tools, thinking, and waiting states", () => {
    const running = {
      id: "m1",
      type: "assistant",
      time: { created: 1 },
      content: [{ type: "tool", name: "read", state: { status: "running", input: { path: "src/a.ts" } } }],
    } as unknown as SessionMessageInfo
    expect(currentStep([running], { permission: false, answer: false })).toMatchObject({ kind: "tool", tool: "read" })
    expect(currentStep([running], { permission: true, answer: false })).toMatchObject({ kind: "permission" })
    expect(currentStep([], { permission: false, answer: false })).toBeUndefined()
  })

  test("shell output readable form strips escapes and keeps the latest redraw", () => {
    expect(readableOutput("[31mred[0m done")).toBe("red done")
    expect(readableOutput("stale\r fresh")).toBe(" fresh")
    const capped = appendedOutput({ text: "x".repeat(70_000), isMissingEarlierOutput: false }, "tail")
    expect(capped.text.length).toBeLessThanOrEqual(65_536)
    expect(capped.isMissingEarlierOutput).toBe(true)
  })
})

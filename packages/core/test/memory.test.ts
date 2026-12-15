import { describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import type { SessionMessage } from "@opencode/schema/session-message"
import { addNote, appendEntry, getSection, listSections, memoryRoot, search } from "@cccode/memory/store"
import { summarizeTurn } from "@cccode/memory/summarize"

const msg = (value: unknown) => value as SessionMessage.Info

function turn(): SessionMessage.Info[] {
  return [
    msg({
      id: "msg_user",
      type: "user",
      text: "Fix the redis cache token=supersecretvalue123 please",
      files: [],
      agents: [],
      skills: [],
      time: { created: "2026-01-01T00:00:00.000Z" },
    }),
    msg({
      id: "msg_assistant",
      type: "assistant",
      agent: "build",
      model: { providerID: "demo", id: "demo-model" },
      content: [
        { type: "tool", id: "tool_1", name: "read", state: { status: "completed" } },
        { type: "text", text: "Done — raised the cache TTL to 60 seconds." },
        { type: "tool", id: "tool_2", name: "edit", state: { status: "completed" } },
        { type: "tool", id: "tool_3", name: "read", state: { status: "completed" } },
      ],
      time: { created: "2026-01-01T00:00:01.000Z" },
    }),
  ]
}

describe("summarizeTurn", () => {
  test("extracts the last user ask, final assistant text, and distinct tools, redacting secrets", () => {
    const summary = summarizeTurn(turn())
    expect(summary?.tools).toEqual(["read", "edit"])
    expect(summary?.lastMessageID).toBe("msg_assistant")
    expect(summary?.user).toContain("redis cache")
    expect(summary?.user).not.toContain("supersecretvalue123")
    expect(summary?.user).toContain("[REDACTED]")
    expect(summary?.assistant).toContain("cache TTL to 60 seconds")
  })

  test("skips incomplete and synthetic-only turns", () => {
    expect(summarizeTurn(turn().slice(0, 1))).toBeUndefined()
    expect(
      summarizeTurn([
        msg({ id: "msg_syn", type: "synthetic", text: "continue", time: { created: "2026-01-01T00:00:00.000Z" } }),
        ...turn().slice(1),
      ]),
    ).toBeUndefined()
  })
})

describe("memory store", () => {
  test("appends entries deduplicated by anchor and reads them back", () => {
    const project = mkdtempSync(path.join(tmpdir(), "cccode-memory-"))
    try {
      const root = memoryRoot(project)
      const entry = {
        sessionID: "ses_one",
        lastMessageID: "msg_assistant",
        time: new Date(2026, 0, 2, 10, 30),
        user: "Fix the redis cache please",
        assistant: "Done — raised the cache TTL to 60 seconds.",
        tools: ["read", "edit"],
      }
      expect(appendEntry(root, entry)).toBe(true)
      expect(appendEntry(root, entry)).toBe(false)
      const sections = listSections(root)
      expect(sections).toHaveLength(1)
      expect(sections[0]?.file).toBe("2026-01-02.md")
      expect(getSection(root, sections[0]!.id)?.text).toContain("cache TTL")
      expect(getSection(root, "2026-01-02.md#9")).toBeUndefined()
    } finally {
      rmSync(project, { recursive: true, force: true })
    }
  })

  test("search ranks matching sections first and ignores empty queries", () => {
    const project = mkdtempSync(path.join(tmpdir(), "cccode-memory-"))
    try {
      const root = memoryRoot(project)
      appendEntry(root, {
        sessionID: "ses_one",
        lastMessageID: "msg_1",
        time: new Date(2026, 0, 2, 10, 30),
        user: "Fix the redis cache",
        assistant: "Raised the redis cache TTL to 60 seconds.",
        tools: ["read"],
      })
      appendEntry(root, {
        sessionID: "ses_two",
        lastMessageID: "msg_2",
        time: new Date(2026, 0, 2, 11, 0),
        user: "Run the postgres migration",
        assistant: "Applied the postgres migration and updated the schema.",
        tools: ["shell"],
      })
      const hits = search(root, "redis cache ttl")
      expect(hits[0]?.snippet).toContain("redis cache")
      expect(search(root, "redis cache")[0]?.heading).toContain("ses_one")
      expect(search(root, "")).toEqual([])
      expect(search(root, "kubernetes")).toEqual([])
    } finally {
      rmSync(project, { recursive: true, force: true })
    }
  })

  test("manual notes dedupe by content", () => {
    const project = mkdtempSync(path.join(tmpdir(), "cccode-memory-"))
    try {
      const root = memoryRoot(project)
      const first = addNote(root, "Deploys happen on Fridays", new Date(2026, 0, 3, 9, 0))
      const second = addNote(root, "Deploys happen on Fridays", new Date(2026, 0, 3, 10, 0))
      expect(second).toEqual(first)
      expect(listSections(root)).toHaveLength(1)
    } finally {
      rmSync(project, { recursive: true, force: true })
    }
  })
})

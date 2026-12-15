export * as MemoryStore from "./store.js"

/**
 * CCcode project memory: Markdown files under `<project>/.cccode/memory/`
 * are the source of truth (human-editable, version-controllable), with a
 * small BM25 index computed on read — no server, no embeddings service,
 * no network. Captured entries are extractive, redacted session summaries
 * appended by the memory plugin when a session goes idle.
 */
import { createHash } from "node:crypto"
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { redactString } from "./redact.js"

export interface MemoryEntry {
  readonly sessionID: string
  readonly lastMessageID: string
  readonly time: Date
  readonly user: string
  readonly assistant: string
  readonly tools: readonly string[]
}

export interface MemorySection {
  readonly id: string
  readonly file: string
  readonly heading: string
  readonly text: string
}

export interface MemoryHit {
  readonly id: string
  readonly file: string
  readonly heading: string
  readonly score: number
  readonly snippet: string
}

export function memoryRoot(projectDirectory: string): string {
  return path.join(projectDirectory, ".cccode", "memory")
}

const pad = (value: number) => String(value).padStart(2, "0")

function dayFile(root: string, time: Date): string {
  return path.join(root, `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())}.md`)
}

function files(root: string): string[] {
  if (!existsSync(root)) return []
  return readdirSync(root)
    .filter((name) => /^\d{4}-\d{2}-\d{2}\.md$/.test(name))
    .sort()
    .reverse()
}

function paragraphs(section: MemorySection): string[] {
  return section.text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("<!--"))
}

export function listSections(root: string): MemorySection[] {
  const sections: MemorySection[] = []
  for (const file of files(root)) {
    const text = readFileSync(path.join(root, file), "utf8")
    const headings = [...text.matchAll(/^## .*$/gm)]
    headings.forEach((match, index) => {
      const start = match.index
      const end = headings[index + 1]?.index ?? text.length
      const heading = match[0].replace(/^##\s*/, "").trim()
      sections.push({ id: `${file}#${index}`, file, heading, text: text.slice(start, end).trim() })
    })
  }
  return sections
}

export function getSection(root: string, id: string): MemorySection | undefined {
  return listSections(root).find((section) => section.id === id)
}

function anchorPresent(root: string, anchor: string): boolean {
  return files(root).some((file) => readFileSync(path.join(root, file), "utf8").includes(anchor))
}

/** Append a captured turn summary unless its anchor is already recorded. Returns true when written. */
export function appendEntry(root: string, entry: MemoryEntry): boolean {
  const anchor = `<!-- cccode-memory:session=${entry.sessionID} last=${entry.lastMessageID} -->`
  if (anchorPresent(root, anchor)) return false
  mkdirSync(root, { recursive: true })
  const heading = `## ${pad(entry.time.getHours())}:${pad(entry.time.getMinutes())} · ${entry.sessionID}`
  const tools = entry.tools.length > 0 ? `\n- Tools: ${entry.tools.join(", ")}` : ""
  appendFileSync(
    dayFile(root, entry.time),
    `${heading}\n${anchor}\n- User: ${entry.user}\n- Assistant: ${entry.assistant}${tools}\n\n`,
  )
  return true
}

/** Append a manual note, deduplicated by content hash. Returns the section id and file. */
export function addNote(root: string, text: string, time: Date = new Date()): { id: string; file: string } {
  const clean = redactString(text.replace(/\s+/g, " ").trim()).slice(0, 2_000)
  const hash = createHash("sha256").update(clean).digest("hex").slice(0, 12)
  const anchor = `<!-- cccode-memory:note=${hash} -->`
  const file = path.basename(dayFile(root, time))
  const existing = listSections(root).find((section) => section.text.includes(anchor))
  if (existing) return { id: existing.id, file: existing.file }
  mkdirSync(root, { recursive: true })
  const index = listSections(root).filter((section) => section.file === file).length
  appendFileSync(dayFile(root, time), `## ${pad(time.getHours())}:${pad(time.getMinutes())} · note\n${anchor}\n- ${clean}\n\n`)
  return { id: `${file}#${index}`, file }
}

const STOP = new Set(["the", "a", "an", "we", "what", "did", "does", "how", "why", "when", "where", "is", "are", "was", "were", "in", "on", "to", "of", "for", "and", "or", "it", "this", "that", "with", "from"])

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9_]+/i)
    .filter((token) => token.length >= 2 && !STOP.has(token))
}

/** BM25 search over memory sections. Local and deterministic; score 0 sections are omitted. */
export function search(root: string, query: string, limit = 5): MemoryHit[] {
  const terms = [...new Set(tokenize(query))]
  if (terms.length === 0) return []
  const sections = listSections(root)
  if (sections.length === 0) return []
  const docs = sections.map((section) => {
    const tokens = tokenize(`${section.heading}\n${section.text}`)
    const counts = new Map<string, number>()
    for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1)
    return { section, counts, length: Math.max(1, tokens.length) }
  })
  const avgLength = docs.reduce((sum, doc) => sum + doc.length, 0) / docs.length
  const scored = docs
    .map((doc) => {
      let score = 0
      for (const term of terms) {
        const tf = doc.counts.get(term) ?? 0
        if (tf === 0) continue
        const df = docs.filter((item) => item.counts.has(term)).length
        const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5))
        score += (idf * (tf * 2.2)) / (tf + 1.2 * (1 - 0.75 + (0.75 * doc.length) / avgLength))
      }
      return { doc, score }
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, limit))
  return scored.map(({ doc, score }) => {
    const lines = paragraphs(doc.section)
    const body = lines.find((line) => terms.some((term) => line.toLowerCase().includes(term))) ?? lines[0] ?? doc.section.heading
    return {
      id: doc.section.id,
      file: doc.section.file,
      heading: doc.section.heading,
      score: Math.round(score * 1000) / 1000,
      snippet: body.length > 220 ? `${body.slice(0, 217)}…` : body,
    }
  })
}

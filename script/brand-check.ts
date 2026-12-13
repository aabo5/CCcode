#!/usr/bin/env bun
import { readFile } from "node:fs/promises"
import path from "node:path"

/**
 * Stage 1 brand gate: the curated product-identity surfaces must resolve
 * through @cccode/brand instead of hard-coded OpenCode literals. This is
 * deliberately scoped to identity surfaces (paths, binary, titles, feed);
 * internal `@opencode/*` package names and protocol identifiers are
 * preserved by design and are not flagged here.
 */

const root = path.resolve(import.meta.dirname, "..")
const failures: string[] = []

async function check(relative: string, label: string, predicate: (text: string) => boolean) {
  const text = await readFile(path.join(root, relative), "utf8").catch(() => "")
  if (!text || !predicate(text)) failures.push(`${label} (${relative})`)
}

const contains = (needle: string) => (text: string) => text.includes(needle)
const excludes = (...needles: string[]) => (text: string) => needles.every((needle) => !text.includes(needle))
const all = (...predicates: ((text: string) => boolean)[]) => (text: string) => predicates.every((p) => p(text))

await check("packages/util/src/global.ts", "global paths use the brand slug", all(contains("slug"), excludes('const app = "opencode"')))
await check("packages/cli/src/database-path.ts", "database filename uses the brand helper", contains("databaseFilename"))
await check("packages/core/src/config/discovery.ts", "config discovery prefers CCcode names", all(contains("allConfigNames"), contains("projectConfigDirectory")))
await check("packages/cli/src/commands/commands.ts", "CLI default name is the CCcode binary", all(contains("binary"), excludes('"OpenCode command line interface"')))
await check("packages/cli/package.json", "cccode is the primary bin (first entry)", (text) => {
  const pkg = JSON.parse(text) as { bin?: Record<string, string> }
  return Object.keys(pkg.bin ?? {})[0] === "cccode"
})
await check("packages/cli/script/build.ts", "build output binary is cccode", contains('const binary = "cccode"'))
await check("packages/tui/src/app.tsx", "terminal title uses the brand name", all(contains("Brand.name"), excludes('setTerminalTitle(renderer, "OpenCode")')))
await check("packages/tui/src/logo.ts", "TUI logo is the CCcode glyph set", all(contains("█▀▀▀ █▀▀▀ █▀▀▀"), excludes("█▀▀█ █▀▀█ █▀▀█ █▀▀▄")))
await check("packages/cli/src/services/updater.ts", "updater fails closed without a CCcode feed", all(contains("updateFeedURL"), contains("feedUnavailable"), excludes("https://opencode.ai/update/api")))
await check("packages/desktop/electron-builder.config.ts", "desktop app ids are ai.cccode.*", (text) => {
  const block = text.split("const APP_IDS")[1]?.split("} as const")[0] ?? ""
  return block.includes("ai.cccode.desktop") && !block.includes("ai.opencode")
})

if (failures.length) {
  console.error("brand-check failed:")
  for (const failure of failures) console.error(`  - ${failure}`)
  process.exit(1)
}
console.log("brand-check ok: product identity surfaces resolve through @cccode/brand")

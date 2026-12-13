export * as CheckpointClassify from "./classify.js"

/**
 * Side-effect classification for the tool-execution journal.
 *
 * Recovery safety derives from this classification plus the journal state,
 * so the default for anything unrecognized is `unknown` (treated as unsafe
 * by the planner). A tool is only `idempotent` with `idempotentVerified`
 * when repetition with the same input is provably harmless; a merely
 * declared hint (for example an MCP `idempotentHint`) is not verification.
 */
import type { SideEffect } from "./types.js"
import { canonicalJson, sha256 } from "./util.js"

export interface ToolInfoLike {
  readonly name?: string
  readonly options?: {
    readonly codemode?: boolean | { readonly idempotent?: boolean }
  }
}

export interface Classification {
  readonly sideEffect: SideEffect
  readonly idempotentVerified: boolean
  readonly idempotencyKey?: string
  readonly compensation?: string
}

const READ_ONLY_TOOLS = new Set([
  "read",
  "grep",
  "glob",
  "webfetch",
  "websearch",
  "classify",
  "question",
  "wait",
  "cancel",
  "skill",
])

const FILE_MUTATION_COMPENSATION =
  "inspect the current file state (diff against the checkpoint/task state) and reconcile; do not replay blindly"

const SHELL_MUTATION_COMPENSATION =
  "inspect the working tree and command effects (for example git status/diff) before deciding whether to retry; do not replay blindly"

const READ_ONLY_SHELL_PREFIXES = [
  "ls",
  "echo",
  "pwd",
  "cat",
  "head",
  "tail",
  "wc",
  "which",
  "env",
  "printenv",
  "date",
  "whoami",
  "hostname",
  "git status",
  "git log",
  "git diff",
  "git show",
  "git branch",
  "git rev-parse",
  "rg",
  "grep",
  "find",
  "ls -",
]

const UNSAFE_SHELL_PATTERNS = [
  /\brm\s+-[^\s]*[rf]/,
  /\brm\s+--recursive\b/,
  /\bgit\s+push\b/,
  /\bgit\s+reset\s+--hard\b/,
  /\bgit\s+clean\s+-[^\s]*f/,
  /\bkubectl\s+(delete|apply)\b/,
  /\bterraform\s+(destroy|apply)\b/,
  /\bdocker\s+(rm|rmi|prune|system\s+prune)\b/,
  /\b(drop|truncate)\s+table\b/i,
  /\bdelete\s+from\b/i,
  /\bcurl\b[^|]*(-X|--request)\s+(POST|PUT|PATCH|DELETE)\b/i,
  /\bwget\b[^|]*(--post-data|--method=(POST|PUT|PATCH|DELETE))/i,
  /\bnpm\s+(publish|unpublish)\b/,
  /\b(brew|apt|dnf|pacman)\s+uninstall\b/,
  /\bmkfs\b/,
  /\bdd\s+if=/,
  />\s*\/dev\/(sd|hd|nvme)/,
]

const MUTATING_SHELL_PREFIXES = [
  "mkdir",
  "touch",
  "cp",
  "mv",
  "tee",
  "sed -i",
  "perl -i",
  "git add",
  "git commit",
  "git checkout",
  "git switch",
  "git restore",
  "git stash",
  "git merge",
  "git rebase",
  "git branch -d",
  "git branch -D",
  "npm install",
  "bun install",
  "bun add",
  "pip install",
  "cargo build",
  "make",
]

function shellCommand(input: unknown): string | undefined {
  if (typeof input !== "object" || input === null) return undefined
  const record = input as Record<string, unknown>
  const command = record.command ?? record.cmd ?? record.script
  return typeof command === "string" ? command : undefined
}

function classifyShell(input: unknown): Classification {
  const command = shellCommand(input)?.trim()
  if (command === undefined || command.length === 0) return { sideEffect: "unknown", idempotentVerified: false }
  // Inspect only the first simple command; compound shells stay unknown
  // unless an unmistakably destructive pattern appears anywhere.
  if (UNSAFE_SHELL_PATTERNS.some((pattern) => pattern.test(command)))
    return { sideEffect: "unsafe", idempotentVerified: false }
  const first = command.split(/[\n;|&]/)[0]?.trim() ?? ""
  const compounded = /[\n;|&]/.test(command) || command.includes("$(") || command.includes("`")
  if (!compounded && READ_ONLY_SHELL_PREFIXES.some((prefix) => first === prefix || first.startsWith(`${prefix} `)))
    return { sideEffect: "read_only", idempotentVerified: true }
  if (!compounded && MUTATING_SHELL_PREFIXES.some((prefix) => first === prefix || first.startsWith(`${prefix} `)))
    return { sideEffect: "compensable", idempotentVerified: false, compensation: SHELL_MUTATION_COMPENSATION }
  return { sideEffect: "unknown", idempotentVerified: false }
}

/** Stable idempotency key for a verified-idempotent call: tool + canonical input hash. */
export function idempotencyKey(tool: string, input: unknown): string {
  return `${tool}:${sha256(canonicalJson(input)).slice(0, 32)}`
}

export function classifyTool(tool: string, info: ToolInfoLike | undefined, input: unknown): Classification {
  const name = tool.split(".").pop() ?? tool

  if (READ_ONLY_TOOLS.has(name)) return { sideEffect: "read_only", idempotentVerified: true }

  if (name === "shell" || name === "bash") return classifyShell(input)

  if (name === "write" || name === "edit" || name === "patch")
    return { sideEffect: "compensable", idempotentVerified: false, compensation: FILE_MUTATION_COMPENSATION }

  if (name === "todowrite")
    return { sideEffect: "idempotent", idempotentVerified: true, idempotencyKey: idempotencyKey(name, input) }

  if (name === "subagent")
    return { sideEffect: "unknown", idempotentVerified: false }

  if (name === "generate_image" || name === "generate_video")
    return { sideEffect: "unknown", idempotentVerified: false }

  if (name.startsWith("checkpoint_"))
    return { sideEffect: "idempotent", idempotentVerified: true, idempotencyKey: idempotencyKey(name, input) }

  // A declared Code Mode idempotent hint (for example from an MCP server's
  // readOnlyHint/idempotentHint) is a claim, not verification.
  const codemode = info?.options?.codemode
  if (codemode !== undefined && typeof codemode === "object" && codemode.idempotent === true)
    return { sideEffect: "idempotent", idempotentVerified: false }

  return { sideEffect: "unknown", idempotentVerified: false }
}

export function isSideEffect(value: unknown): value is SideEffect {
  return value === "read_only" || value === "idempotent" || value === "compensable" || value === "unsafe" || value === "unknown"
}

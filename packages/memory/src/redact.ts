export * as CheckpointRedact from "./redact.js"

/**
 * Centralized secret redaction for everything the checkpoint journal may
 * persist. Applied before persistence, never after: raw tool inputs and
 * results can carry credentials in values, keys, URLs, and free text.
 *
 * This is a best-effort textual filter, not a proof of absence — callers
 * also truncate and hash. The journal stores summaries and hashes rather
 * than payloads wherever possible.
 */

const REDACTED = "[REDACTED]"

const SECRET_KEY =
  /(secret|token|password|passwd|api[_-]?key|access[_-]?key|auth|cookie|credential|private[_-]?key|client[_-]?secret|session[_-]?key)/i

const PATTERNS: ReadonlyArray<RegExp> = [
  // Private key blocks.
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  // Authorization schemes.
  /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  // Well-known token shapes.
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\bsk-ant-[A-Za-z0-9_-]{16,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
  // JWTs.
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  // URL userinfo passwords: scheme://user:password@host
  /([a-z][a-z0-9+.-]*:\/\/[^:\s/@]+:)[^@\s/]+@/gi,
  // key=value / key: value pairs for secret-looking keys (value may be quoted).
  /\b([A-Za-z0-9_-]*(?:secret|token|password|passwd|api[_-]?key|access[_-]?key|authorization|cookie|credential|private[_-]?key|client[_-]?secret|auth)[A-Za-z0-9_-]*\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi,
  // Bare high-entropy tokens echoed into free text or error messages (for
  // example a token printed by a failing command). Long mixed-case
  // alphanumeric runs with digits are far more likely credentials than
  // prose; losing an opaque ID in a journal summary is acceptable.
  /\b(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{16,}\b/g,
]

export function redactString(value: string): string {
  let out = value
  for (const pattern of PATTERNS) out = out.replace(pattern, (_match, prefix?: string) =>
    prefix !== undefined && /[:=]\s*$/.test(prefix) ? `${prefix}${REDACTED}` : REDACTED,
  )
  // URL userinfo replacement above keeps scheme://user: and drops the password.
  return out
}

/** Deep-redact a JSON-shaped value: secret-looking keys lose their values. */
export function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 12) return "[truncated: too deep]"
  if (typeof value === "string") return redactString(value)
  if (Array.isArray(value)) return value.map((item) => redactValue(item, depth + 1))
  if (typeof value === "object" && value !== null) {
    const out: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value)) {
      out[key] = SECRET_KEY.test(key) ? REDACTED : redactValue(item, depth + 1)
    }
    return out
  }
  return value
}

export const MAX_SUMMARY_LENGTH = 2_000

/**
 * Compact summary suitable for the journal: redacted JSON, truncated.
 * Non-JSON values degrade to a typed placeholder with their length.
 */
export function summarizeForJournal(value: unknown): string {
  if (value === undefined) return ""
  if (typeof value === "string") {
    const redacted = redactString(value)
    return redacted.length > MAX_SUMMARY_LENGTH ? `${redacted.slice(0, MAX_SUMMARY_LENGTH)}…` : redacted
  }
  try {
    const json = JSON.stringify(redactValue(value))
    if (json === undefined) return ""
    return json.length > MAX_SUMMARY_LENGTH ? `${json.slice(0, MAX_SUMMARY_LENGTH)}…` : json
  } catch {
    return `[unserializable ${value === null ? "null" : typeof value}]`
  }
}

/** Redact an error message for persistence. */
export function redactError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  const redacted = redactString(message)
  return redacted.length > MAX_SUMMARY_LENGTH ? `${redacted.slice(0, MAX_SUMMARY_LENGTH)}…` : redacted
}

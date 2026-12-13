/**
 * Secret redaction for audit records. Same pattern set as the Stage 3
 * checkpoint redactor (defense in depth, not a completeness proof):
 * audit fields are additionally clamped, and records never carry raw
 * prompts, outputs, or credentials by construction.
 */

const REDACTED = "[REDACTED]"

const PATTERNS: ReadonlyArray<RegExp> = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\bsk-ant-[A-Za-z0-9_-]{16,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  /([a-z][a-z0-9+.-]*:\/\/[^:\s/@]+:)[^@\s/]+@/gi,
  /\b([A-Za-z0-9_-]*(?:secret|token|password|passwd|api[_-]?key|access[_-]?key|authorization|cookie|credential|private[_-]?key|client[_-]?secret|auth)[A-Za-z0-9_-]*\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi,
  /\b(?!(?:task|team|msg|ses|call|proposal|proj|req|ev|subj|audit)_)(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{16,}\b/g,
]

export function redactText(value: string): string {
  let out = value
  for (const pattern of PATTERNS) {
    out = out.replace(pattern, (match, prefix?: string) =>
      prefix !== undefined && /[:=]\s*$/.test(prefix) && match.startsWith(prefix)
        ? `${prefix}${REDACTED}`
        : REDACTED,
    )
  }
  return out
}

export function clampRedacted(value: string, max: number): string {
  const redacted = redactText(value)
  return redacted.length > max ? `${redacted.slice(0, max)}…` : redacted
}

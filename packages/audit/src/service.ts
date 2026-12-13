/**
 * Audit service: redacting, clamped, hash-chained appends plus filtered
 * inspection. Records never carry raw prompts, outputs, or credentials by
 * construction — every free-text field is redacted and length-clamped at
 * this boundary, whatever the caller passes.
 */
import { clampRedacted } from "./redact.js"
import type { AuditStore } from "./store.js"
import { nowIso } from "./store.js"
import type { AuditQuery, AuditRecord, AuditRecordInput } from "./types.js"

let sequence = 0
function nextID(): string {
  sequence = (sequence + 1) % 1_679_616
  return `audit_${Date.now().toString(36)}${process.pid.toString(36)}${sequence.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

const FIELD_LIMITS = {
  action: 120,
  actor: 200,
  actorRole: 80,
  target: 500,
  permission: 120,
  result: 200,
  reason: 1000,
} as const

function clampField(value: string | undefined, max: number): string | null {
  if (value === undefined || value === "") return null
  return clampRedacted(value, max)
}

export class AuditService {
  constructor(private readonly store: AuditStore) {}

  record(input: AuditRecordInput): AuditRecord {
    return this.store.append({
      id: nextID(),
      timestamp: nowIso(),
      category: input.category,
      action: clampRedacted(input.action, FIELD_LIMITS.action),
      actor: clampRedacted(input.actor, FIELD_LIMITS.actor),
      actorRole: clampField(input.actorRole, FIELD_LIMITS.actorRole),
      sessionID: clampField(input.sessionID, 200),
      teamID: clampField(input.teamID, 200),
      target: clampField(input.target, FIELD_LIMITS.target),
      permission: clampField(input.permission, FIELD_LIMITS.permission),
      decision: input.decision ?? "info",
      result: clampField(input.result, FIELD_LIMITS.result),
      reason: clampField(input.reason, FIELD_LIMITS.reason),
      relatedID: clampField(input.relatedID, 200),
    })
  }

  query(query: AuditQuery = {}): AuditRecord[] {
    return this.store.query(query)
  }

  get(idOrSeq: string): AuditRecord | null {
    const bySeq = /^\d+$/.test(idOrSeq) ? this.store.getBySeq(Number(idOrSeq)) : null
    return bySeq ?? this.store.getByID(idOrSeq)
  }

  verify() {
    return this.store.verifyChain()
  }

  diagnostics() {
    return this.store.diagnostics()
  }
}

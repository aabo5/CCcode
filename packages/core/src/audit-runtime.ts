export * as AuditRuntime from "./audit-runtime.js"

/**
 * Shared best-effort audit recording for core services and plugins
 * (Stage 6). One cached store per database path; recording never throws
 * into the caller's operation — audit failure is logged by the caller or
 * swallowed here, because the audit log must not become a denial-of-service
 * lever against ordinary work. (Integrity verification via
 * `cccode audit verify` detects gaps after the fact.)
 */
import { AuditService, AuditStore, type AuditRecordInput } from "@cccode/audit"
import { envValue } from "@opencode/util/brand"
import { Effect } from "effect"
import path from "node:path"

export function auditDatabasePath(stateDir: string): string {
  return envValue(process.env, "AUDIT_DB") ?? path.join(stateDir, "cccode", "audit.db")
}

const cache = new Map<string, Promise<{ store: AuditStore; service: AuditService }>>()

export function openAudit(stateDir: string): Promise<{ store: AuditStore; service: AuditService }> {
  const key = auditDatabasePath(stateDir)
  const existing = cache.get(key)
  if (existing) return existing
  const opened = AuditStore.open(key).then((store) => ({ store, service: new AuditService(store) }))
  cache.set(key, opened)
  opened.catch((): boolean => cache.delete(key))
  return opened
}

export async function recordAudit(stateDir: string, input: AuditRecordInput): Promise<void> {
  try {
    const { service } = await openAudit(stateDir)
    service.record(input)
  } catch {
    /* best effort: auditing must not break the audited operation */
  }
}

/** Effect form for plugin/service code paths. */
export const recordAuditEffect = (stateDir: string, input: AuditRecordInput) =>
  Effect.promise(() => recordAudit(stateDir, input)).pipe(Effect.ignore)

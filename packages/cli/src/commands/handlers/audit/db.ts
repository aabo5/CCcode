import { AuditStore } from "@cccode/audit"
import { Global } from "@opencode/util/global"
import { Effect } from "effect"
import { existsSync } from "node:fs"
import path from "node:path"

export const auditDatabasePath = (stateDir: string) =>
  process.env.CCCODE_AUDIT_DB ?? path.join(stateDir, "cccode", "audit.db")

export const openAuditDatabase = (readOnly: boolean) =>
  Effect.gen(function* () {
    const global = yield* Global.Service
    const databasePath = auditDatabasePath(global.state)
    if (readOnly && !existsSync(databasePath)) return undefined
    return yield* Effect.promise(() => AuditStore.open(databasePath, { readOnly }))
  })

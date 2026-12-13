import { AuditService, planRetention, type RetentionCandidate } from "@cccode/audit"
import { TeamStore } from "@cccode/team"
import { VerifyStore } from "@cccode/verify"
import { Global } from "@opencode/util/global"
import { Option } from "effect"
import { EOL } from "node:os"
import { Effect } from "effect"
import { existsSync } from "node:fs"
import path from "node:path"
import { Commands } from "../../commands"
import { Runtime } from "../../../framework/runtime"
import { auditDatabasePath } from "./db"

export default Runtime.handler(
  Commands.commands.audit.commands.purge,
  Effect.fn("cli.audit.purge")(function* (input) {
    const global = yield* Global.Service
    const days = Math.min(3650, Math.max(1, Math.trunc(Number.parseInt(Option.getOrUndefined(input.days) ?? "", 10) || 90)))
    const cutoff = new Date(Date.now() - days * 86_400_000).toISOString()
    const confirm = input.confirm === true

    const teamPath = process.env.CCCODE_TEAM_DB ?? path.join(global.state, "cccode", "team.db")
    const verifyPath = process.env.CCCODE_VERIFY_DB ?? path.join(global.state, "cccode", "verify.db")

    const teamStore = existsSync(teamPath) ? yield* Effect.promise(() => TeamStore.open(teamPath)) : undefined
    const verifyStore = existsSync(verifyPath) ? yield* Effect.promise(() => VerifyStore.open(verifyPath)) : undefined
    try {
      const candidates: RetentionCandidate[] = []
      const teamCandidates = teamStore ? teamStore.listPurgeCandidates(cutoff) : []
      const verifyCandidates = verifyStore ? verifyStore.listPurgeCandidates(cutoff) : []
      for (const c of teamCandidates)
        candidates.push({ kind: "team_message", id: c.id, createdAt: c.createdAt, referenced: false, activeOwner: false, detail: c.teamID })
      for (const c of verifyCandidates)
        candidates.push({ kind: "verify_evidence_stale", id: c.id, createdAt: c.createdAt, referenced: false, activeOwner: false, detail: c.subjectID })

      const plan = planRetention(candidates, { retentionDays: { team_message: days, verify_evidence_stale: days } })
      const lines = [
        `Retention purge ${confirm ? "(CONFIRMED)" : "(dry run)"} cutoff=${cutoff}`,
        `Eligible: ${plan.eligible.length} (team messages ${plan.eligible.filter((c) => c.kind === "team_message").length}, stale verify evidence ${plan.eligible.filter((c) => c.kind === "verify_evidence_stale").length})`,
        `Preserved: ${plan.preserved.length}`,
        `Note: checkpoint executions purge via the checkpoint_purge tool; audit records are never purged.`,
      ]
      if (!confirm) {
        lines.push("Re-run with --confirm to delete exactly the eligible records listed above.")
        process.stdout.write(lines.join(EOL) + EOL)
        return
      }
      const teamIDs = plan.eligible.filter((c) => c.kind === "team_message").map((c) => c.id)
      const verifyIDs = plan.eligible.filter((c) => c.kind === "verify_evidence_stale").map((c) => c.id)
      const removedTeam = teamStore ? teamStore.purgeMessages(teamIDs) : 0
      const removedVerify = verifyStore ? verifyStore.purgeEvidence(verifyIDs) : 0
      lines.push(`Removed: team messages=${removedTeam} stale evidence=${removedVerify}`)
      process.stdout.write(lines.join(EOL) + EOL)
    } finally {
      teamStore?.close()
      verifyStore?.close()
    }

    // Record the purge operation itself in the audit log (append-only).
    const auditStore = yield* Effect.promise(() => import("@cccode/audit").then((m) => m.AuditStore.open(auditDatabasePath(global.state))))
    try {
      new AuditService(auditStore).record({
        category: "retention",
        action: confirm ? "retention_purge_executed" : "retention_purge_dry_run",
        actor: "cli",
        target: `cutoff=${cutoff} days=${days}`,
        decision: "approved",
        result: confirm ? "executed" : "dry run",
      })
    } finally {
      auditStore.close()
    }
  }),
)

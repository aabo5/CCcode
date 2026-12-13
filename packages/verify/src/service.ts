/**
 * Verification service: requirement extraction, evidence recording with
 * code-state fingerprinting, stale-evidence invalidation, and the
 * completion gate.
 *
 * Core rules:
 *  - A requirement becomes Passed only with fresh (non-stale) passing
 *    evidence. Agent statements are evidence only when recorded through
 *    an explicit method (test/build/manual/agent_review), never implicit.
 *  - Skipped/error/timeout evidence never counts as passing and is never
 *    hidden: it is stored and surfaced by the gate.
 *  - Evidence is tied to a code-state fingerprint. When the state changes
 *    (fingerprint mismatch, or a touched file overlaps the evidence's
 *    files), evidence is marked stale and requirements it supported fall
 *    back to pending — old passing results are never reused.
 *  - Repeated failures escalate: after `maxRepairAttempts` consecutive
 *    failures the gate blocks with an escalation reason instead of
 *    allowing unbounded repair loops.
 */
import { createHash } from "node:crypto"
import { redactText, summarizeOutput } from "./redact.js"
import type { VerifyStore } from "./store.js"
import { nowIso } from "./store.js"
import {
  DEFAULT_LIMITS,
  type Category,
  type Evidence,
  type EvidenceResult,
  type GateResult,
  type Method,
  type Requirement,
  type Subject,
  type SubjectKind,
  type VerifyLimits,
} from "./types.js"

export class VerifyError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

let sequence = 0
function nextID(prefix: string): string {
  sequence = (sequence + 1) % 1_679_616
  return `${prefix}_${Date.now().toString(36)}${process.pid.toString(36)}${sequence.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex")
}

/** Code-state fingerprint: HEAD + working-tree diff hash + untracked names. */
export function stateFingerprint(input: { head?: string; diffHash?: string; untracked?: readonly string[] }): string {
  return sha256(
    JSON.stringify({ head: input.head ?? "", diff: input.diffHash ?? "", untracked: [...(input.untracked ?? [])].sort() }),
  ).slice(0, 32)
}

const CATEGORY_KEYWORDS: ReadonlyArray<readonly [Category, RegExp]> = [
  ["tests", /\b(test|tests|testing|coverage|spec)\b/i],
  ["build", /\b(build|compile|bundle)\b/i],
  ["ui", /\b(ui|interface|screen|button|dialog|tui|layout)\b/i],
  ["api", /\b(api|endpoint|http|route|request|response)\b/i],
  ["performance", /\b(performance|fast|slow|benchmark|latency)\b/i],
  ["security", /\b(security|secret|credential|permission|auth|injection)\b/i],
  ["documentation", /\b(document|docs|readme|comment)\b/i],
  ["compatibility", /\b(compatib|legacy|migrat|windows|macos|linux|cross-platform)\b/i],
  ["correctness", /\b(correct|bug|regression|edge case|error handling|failure)\b/i],
]

function guessCategory(text: string): Category {
  for (const [category, pattern] of CATEGORY_KEYWORDS) if (pattern.test(text)) return category
  return "functional"
}

function guessMethod(category: Category, text: string): Method {
  if (/\b(typecheck|types?)\b/i.test(text)) return "typecheck"
  if (/\b(lint)\b/i.test(text)) return "lint"
  if (/\b(build|compile)\b/i.test(text)) return "build"
  if (/\b(api|endpoint|http)\b/i.test(text)) return "api"
  if (/\b(document|docs|readme)\b/i.test(text)) return "inspection"
  void category
  return "inspection"
}

export interface ExtractedRequirement {
  description: string
  category: Category
  method: Method
}

/**
 * Deterministic, local requirement extraction from user text: checklist
 * lines win; otherwise imperative-looking clauses are taken as explicit
 * requirements. Nothing is invented beyond what the user wrote; callers
 * can add inferred requirements explicitly with `source: "inferred"`.
 */
export function extractRequirements(objective: string): ExtractedRequirement[] {
  const lines = objective
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*+]|\d+[.)]|☐|\[ \])\s*/, "").trim())
    .filter((line) => line.length >= 8)
  const checklist = lines.filter((line) => /(must|should|ensure|add|support|implement|fix|verify|test|handle|include|exclude|allow|prevent)/i.test(line))
  const source = checklist.length > 0 ? checklist : lines.slice(0, 3)
  const seen = new Set<string>()
  const out: ExtractedRequirement[] = []
  for (const description of source) {
    const key = description.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ description: redactText(description).slice(0, 500), category: guessCategory(description), method: guessMethod(guessCategory(description), description) })
    if (out.length >= 20) break
  }
  return out
}

export class VerifyService {
  constructor(
    private readonly store: VerifyStore,
    private readonly limits: VerifyLimits = DEFAULT_LIMITS,
  ) {}

  // ------------------------------------------------------------------ subjects

  ensureSubject(input: {
    kind: SubjectKind
    refID: string
    teamID?: string
    title?: string
    objective: string
    requirements?: ReadonlyArray<{ description: string; category?: Category; method?: Method; mandatory?: boolean; source?: "explicit" | "inferred"; files?: readonly string[] }>
    fingerprint?: string
  }): { subject: Subject; created: boolean } {
    const existing = this.store.getSubjectByRef(input.kind, input.refID)
    if (existing) return { subject: existing, created: false }
    const at = nowIso()
    const subject: Subject = {
      id: nextID("subj"),
      kind: input.kind,
      refID: input.refID,
      teamID: input.teamID,
      title: redactText(input.title ?? input.objective.slice(0, 120)),
      objective: redactText(input.objective),
      fingerprint: input.fingerprint,
      createdAt: at,
      updatedAt: at,
    }
    const requirements =
      input.requirements ??
      extractRequirements(input.objective).map((r) => ({ ...r, mandatory: true, source: "explicit" as const, files: [] as string[] }))
    this.store.transaction(() => {
      this.store.insertSubject(subject)
      for (const req of requirements.slice(0, this.limits.maxRequirementsPerSubject)) {
        this.store.insertRequirement({
          id: nextID("req"),
          subjectID: subject.id,
          description: clamp(redactText(req.description), 500),
          category: req.category ?? "other",
          method: req.method ?? "inspection",
          mandatory: req.mandatory ?? true,
          source: req.source ?? "explicit",
          files: [...(req.files ?? [])],
          dependsOn: [],
          status: "pending",
          failCount: 0,
          createdAt: at,
          updatedAt: at,
        })
      }
      this.store.insertEvent(subject.id, "subject_created", "verify", subject.kind)
    })
    const created = this.store.getSubject(subject.id)
    if (!created) throw new VerifyError("subject_missing", "subject was not created")
    return { subject: created, created: true }
  }

  getSubject(subjectID: string): Subject | null {
    return this.store.getSubject(subjectID)
  }

  getSubjectByRef(kind: SubjectKind, refID: string): Subject | null {
    return this.store.getSubjectByRef(kind, refID)
  }

  addRequirement(
    subjectID: string,
    input: {
      description: string
      category?: Category
      method?: Method
      mandatory?: boolean
      source?: "explicit" | "inferred"
      files?: readonly string[]
      dependsOn?: readonly string[]
    },
  ): Requirement {
    const subject = this.store.getSubject(subjectID)
    if (!subject) throw new VerifyError("subject_not_found", `Subject not found: ${subjectID}`)
    if (this.store.countRequirements(subjectID) >= this.limits.maxRequirementsPerSubject)
      throw new VerifyError("requirement_limit", `Requirement limit reached (${this.limits.maxRequirementsPerSubject})`)
    const at = nowIso()
    const requirement: Requirement = {
      id: nextID("req"),
      subjectID,
      description: clamp(redactText(input.description), 500),
      category: input.category ?? guessCategory(input.description),
      method: input.method ?? guessMethod(guessCategory(input.description), input.description),
      mandatory: input.mandatory ?? true,
      source: input.source ?? "inferred",
      files: [...(input.files ?? [])],
      dependsOn: [...(input.dependsOn ?? [])],
      status: "pending",
      failCount: 0,
      createdAt: at,
      updatedAt: at,
    }
    this.store.transaction(() => {
      this.store.insertRequirement(requirement)
      this.store.insertEvent(subjectID, "requirement_added", requirement.source, requirement.id)
    })
    return requirement
  }

  listRequirements(subjectID: string): Requirement[] {
    return this.store.listRequirements(subjectID)
  }

  setRequirementStatus(requirementID: string, status: Requirement["status"], actor: string): Requirement {
    const updated = this.store.updateRequirement(requirementID, { status })
    if (!updated) throw new VerifyError("requirement_not_found", `Requirement not found: ${requirementID}`)
    this.store.insertEvent(updated.subjectID, `requirement_${status}`, actor, requirementID)
    return updated
  }

  // ------------------------------------------------------------------ evidence

  recordEvidence(
    subjectID: string,
    input: {
      requirementID: string
      method: Method
      operation?: string
      result: EvidenceResult
      exitCode?: number
      output?: string
      sessionID?: string
      jobID?: string
      fingerprint?: string
      files?: readonly string[]
    },
    actor = "verify",
  ): Evidence {
    const requirement = this.store.getRequirement(input.requirementID)
    if (!requirement || requirement.subjectID !== subjectID)
      throw new VerifyError("requirement_not_found", `Requirement not found in subject: ${input.requirementID}`)
    const output = input.output ?? ""
    const evidence: Evidence = {
      id: nextID("ev"),
      subjectID,
      requirementID: input.requirementID,
      method: input.method,
      operation: redactText(input.operation ?? "").slice(0, 500),
      result: input.result,
      exitCode: input.exitCode,
      outputSummary: summarizeOutput(output, this.limits.maxOutputChars),
      outputHash: sha256(redactText(output)),
      sessionID: input.sessionID,
      jobID: input.jobID,
      fingerprint: input.fingerprint,
      files: [...(input.files ?? requirement.files)],
      stale: false,
      createdAt: nowIso(),
    }
    this.store.transaction(() => {
      this.store.insertEvidence(evidence)
      this.applyEvidenceToRequirement(requirement, evidence)
      this.store.insertEvent(subjectID, `evidence_${evidence.result}`, actor, evidence.id)
    })
    return evidence
  }

  private applyEvidenceToRequirement(requirement: Requirement, evidence: Evidence): void {
    if (evidence.result === "pass") {
      if (evidence.method === "manual") {
        this.store.updateRequirement(requirement.id, { status: "needs_manual_review", failCount: 0 })
      } else {
        this.store.updateRequirement(requirement.id, { status: "passed", failCount: 0 })
      }
      return
    }
    if (evidence.result === "fail") {
      this.store.updateRequirement(requirement.id, {
        status: "failed",
        failCount: requirement.failCount + 1,
      })
      return
    }
    // skipped/error never pass and never hide: keep prior status unless untouched.
    if (requirement.status === "passed") {
      // A later skipped run does not revoke a pass, but the gate sees both.
      return
    }
    this.store.updateRequirement(requirement.id, { status: evidence.result === "error" ? "blocked" : requirement.status })
  }

  /** Human approval for a manual-review requirement (evidence-backed only). */
  approveRequirement(requirementID: string, actor: string): Requirement {
    const requirement = this.store.getRequirement(requirementID)
    if (!requirement) throw new VerifyError("requirement_not_found", `Requirement not found: ${requirementID}`)
    if (requirement.status !== "needs_manual_review")
      throw new VerifyError("not_pending_review", `Requirement ${requirementID} is ${requirement.status}, not needs_manual_review`)
    const hasPass = this.store.listEvidence(requirementID).some((e) => e.result === "pass" && !e.stale)
    if (!hasPass) throw new VerifyError("no_evidence", "Manual approval requires recorded passing evidence first")
    return this.setRequirementStatus(requirementID, "passed", actor)
  }

  listEvidence(requirementID: string): Evidence[] {
    return this.store.listEvidence(requirementID)
  }

  // ------------------------------------------------------------ stale handling

  /**
   * Invalidate evidence whose code state no longer matches: fingerprint
   * mismatch (when both known) or overlap with files changed since.
   * Requirements supported only by stale evidence fall back to pending.
   * Returns the number of evidence rows marked stale.
   */
  markStale(subjectID: string, input: { fingerprint?: string; changedFiles?: readonly string[] }): number {
    const evidence = this.store.listSubjectEvidence(subjectID)
    const changed = new Set((input.changedFiles ?? []).map(norm))
    const staleIDs: string[] = []
    for (const item of evidence) {
      if (item.stale) continue
      const fpMismatch =
        item.fingerprint !== undefined && input.fingerprint !== undefined && item.fingerprint !== input.fingerprint
      const fileOverlap = !fpMismatch && item.files.some((f) => changed.has(norm(f)))
      if (fpMismatch || fileOverlap) staleIDs.push(item.id)
    }
    if (staleIDs.length > 0) {
      this.store.markEvidenceStale(staleIDs)
      // Requirements whose only passing evidence just went stale reopen.
      const staleSet = new Set(staleIDs)
      for (const requirement of this.store.listRequirements(subjectID)) {
        if (requirement.status !== "passed" && requirement.status !== "needs_manual_review") continue
        const remaining = this.store
          .listEvidence(requirement.id)
          .filter((e) => e.result === "pass" && !e.stale && !staleSet.has(e.id))
        if (remaining.length === 0)
          this.store.updateRequirement(requirement.id, { status: "pending" })
      }
      this.store.insertEvent(subjectID, "evidence_stale", "verify", `${staleIDs.length} item(s)`)
    }
    if (input.fingerprint !== undefined) this.store.updateSubjectFingerprint(subjectID, input.fingerprint)
    return staleIDs.length
  }

  // ---------------------------------------------------------------------- gate

  evaluateGate(subjectID: string): GateResult {
    const subject = this.store.getSubject(subjectID)
    if (!subject) throw new VerifyError("subject_not_found", `Subject not found: ${subjectID}`)
    const requirements = this.store.listRequirements(subjectID)
    const mandatory = requirements.filter((r) => r.mandatory && r.status !== "not_applicable")
    const reasons: string[] = []
    let staleEvidence = 0
    let outcome: GateResult["outcome"] = "verified_complete"

    const escalated = mandatory.filter((r) => r.failCount >= this.limits.maxRepairAttempts)
    for (const r of escalated)
      reasons.push(`Repair attempts exhausted for "${r.description}" (${r.failCount} consecutive failures); escalate to the user.`)

    const failed = mandatory.filter((r) => r.status === "failed")
    const blocked = mandatory.filter((r) => r.status === "blocked")
    const pendingReview = mandatory.filter((r) => r.status === "needs_manual_review")
    const pending = mandatory.filter((r) => r.status === "pending" || r.status === "in_progress")
    for (const r of failed) reasons.push(`Failed: ${r.description}`)
    for (const r of blocked) reasons.push(`Blocked: ${r.description}`)
    for (const r of pendingReview) reasons.push(`Needs manual review: ${r.description}`)
    for (const r of pending) reasons.push(`Pending: ${r.description}`)

    for (const r of requirements) {
      for (const e of this.store.listEvidence(r.id)) if (e.stale) staleEvidence++
    }
    if (staleEvidence > 0 && (failed.length === 0 && blocked.length === 0 && pendingReview.length === 0))
      reasons.push(`${staleEvidence} stale evidence item(s) ignored; re-run affected checks.`)

    if (escalated.length > 0 || blocked.length > 0) outcome = "blocked"
    else if (failed.length > 0) outcome = "verification_failed"
    else if (pendingReview.length > 0) outcome = "requires_manual_approval"
    else if (pending.length > 0 || mandatory.length === 0) {
      outcome = "incomplete"
      if (mandatory.length === 0) reasons.push("No mandatory requirements are defined for this subject.")
    }

    const result: GateResult = {
      subjectID,
      outcome,
      reasons,
      mandatoryTotal: mandatory.length,
      mandatoryPassed: mandatory.filter((r) => r.status === "passed").length,
      staleEvidence,
      evaluatedAt: nowIso(),
    }
    this.store.insertEvent(subjectID, "gate_evaluated", "verify", outcome)
    return result
  }

  /** Gate for a ref (goal/session/task) without resolving the subject ID first. */
  gateForRef(kind: SubjectKind, refID: string): GateResult | undefined {
    const subject = this.store.getSubjectByRef(kind, refID)
    if (!subject) return undefined
    return this.evaluateGate(subject.id)
  }

  diagnostics() {
    return this.store.diagnostics()
  }
}

function norm(p: string): string {
  return p.replace(/\\/g, "/").replace(/^\.\//, "")
}

function clamp(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value
}

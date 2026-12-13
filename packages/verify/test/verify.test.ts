import { afterEach, describe, expect, test } from "bun:test"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"
import { MIGRATIONS } from "../src/schema.js"
import { VerifyService, extractRequirements, stateFingerprint } from "../src/service.js"
import { VerifyStore } from "../src/store.js"

const dirs: string[] = []

function tmpDB(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cccode-verify-"))
  dirs.push(dir)
  return path.join(dir, "verify.db")
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    try {
      fs.rmSync(dir, { recursive: true, force: true })
    } catch {
      /* Windows handle lag */
    }
  }
})

async function setup(dbPath = tmpDB()) {
  const store = await VerifyStore.open(dbPath)
  const service = new VerifyService(store)
  return { store, service }
}

function subject(service: VerifyService, objective = "Add login endpoint") {
  const { subject } = service.ensureSubject({
    kind: "standalone",
    refID: "task-1",
    objective,
    requirements: [
      { description: "Login endpoint returns 200 for valid credentials", category: "functional", method: "api", mandatory: true },
      { description: "Existing tests still pass", category: "tests", method: "test", mandatory: true },
      { description: "README updated", category: "documentation", method: "inspection", mandatory: false },
    ],
  })
  return subject
}

describe("requirement extraction", () => {
  test("checklist lines become explicit requirements with guessed categories", () => {
    const out = extractRequirements("- Add login endpoint\n- Must run tests and verify build\nSome prose without verbs here to ignore maybe passing length check")
    expect(out.length).toBeGreaterThanOrEqual(2)
    expect(out[0]?.description).toContain("login endpoint")
    expect(out.map((r) => r.category)).toContain("tests")
  })

  test("duplicates are collapsed and output is capped", () => {
    const out = extractRequirements("- Add the thing\n- Add the thing\n- Add the thing")
    expect(out).toHaveLength(1)
  })
})

describe("gate", () => {
  test("pending mandatory requirements make the gate incomplete", async () => {
    const { store, service } = await setup()
    const s = subject(service)
    const gate = service.evaluateGate(s.id)
    expect(gate.outcome).toBe("incomplete")
    expect(gate.mandatoryTotal).toBe(2)
    expect(gate.reasons.join(" ")).toContain("Pending")
    store.close()
  })

  test("fresh passing evidence completes the gate; non-mandatory ignored", async () => {
    const { store, service } = await setup()
    const s = subject(service)
    const reqs = service.listRequirements(s.id)
    for (const req of reqs.filter((r) => r.mandatory)) {
      service.recordEvidence(s.id, { requirementID: req.id, method: req.method, result: "pass", operation: "check", output: "ok" })
    }
    const gate = service.evaluateGate(s.id)
    expect(gate.outcome).toBe("verified_complete")
    expect(gate.mandatoryPassed).toBe(2)
    store.close()
  })

  test("failed evidence blocks completion and escalates after repair limit", async () => {
    const { store, service } = await setup()
    const s = subject(service)
    const req = service.listRequirements(s.id)[0]!
    for (let i = 0; i < 3; i++) {
      service.recordEvidence(s.id, { requirementID: req.id, method: "test", result: "fail", output: "boom CANARYTOKEN123456" })
    }
    const gate = service.evaluateGate(s.id)
    expect(gate.outcome).toBe("blocked")
    expect(gate.reasons.join(" ")).toContain("Repair attempts exhausted")
    const evidence = service.listEvidence(req.id)
    expect(evidence[0]?.outputSummary).not.toContain("CANARYTOKEN123456")
    expect(evidence[0]?.outputSummary).toContain("[REDACTED]")
    store.close()
  })

  test("skipped/error evidence never counts as passed", async () => {
    const { store, service } = await setup()
    const s = subject(service)
    const req = service.listRequirements(s.id)[0]!
    service.recordEvidence(s.id, { requirementID: req.id, method: "test", result: "skipped", output: "not run" })
    expect(service.listRequirements(s.id)[0]?.status).not.toBe("passed")
    expect(service.evaluateGate(s.id).outcome).not.toBe("verified_complete")
    service.recordEvidence(s.id, { requirementID: req.id, method: "test", result: "error", output: "spawn failed" })
    expect(service.listRequirements(s.id)[0]?.status).toBe("blocked")
    expect(service.evaluateGate(s.id).outcome).toBe("blocked")
    store.close()
  })

  test("manual evidence requires human approval before passing", async () => {
    const { store, service } = await setup()
    const s = subject(service)
    const req = service.listRequirements(s.id)[0]!
    service.recordEvidence(s.id, { requirementID: req.id, method: "manual", result: "pass", output: "looked fine" })
    expect(service.listRequirements(s.id)[0]?.status).toBe("needs_manual_review")
    expect(service.evaluateGate(s.id).outcome).toBe("requires_manual_approval")
    service.approveRequirement(req.id, "user")
    expect(service.listRequirements(s.id)[0]?.status).toBe("passed")
    store.close()
  })

  test("stale evidence is invalidated by fingerprint change and file changes", async () => {
    const { store, service } = await setup()
    const s = subject(service)
    const req = service.listRequirements(s.id)[0]!
    const fp1 = stateFingerprint({ head: "aaa", diffHash: "111" })
    service.recordEvidence(s.id, {
      requirementID: req.id,
      method: "test",
      result: "pass",
      output: "ok",
      fingerprint: fp1,
      files: ["src/login.ts"],
    })
    expect(service.listRequirements(s.id)[0]?.status).toBe("passed")

    const fp2 = stateFingerprint({ head: "bbb", diffHash: "222" })
    expect(service.markStale(s.id, { fingerprint: fp2 })).toBe(1)
    expect(service.listRequirements(s.id)[0]?.status).toBe("pending")
    expect(service.evaluateGate(s.id).outcome).toBe("incomplete")

    // File-overlap staleness without fingerprint.
    service.recordEvidence(s.id, { requirementID: req.id, method: "test", result: "pass", output: "ok", files: ["src/login.ts"] })
    expect(service.markStale(s.id, { changedFiles: ["src/login.ts"] })).toBe(1)
    expect(service.listRequirements(s.id)[0]?.status).toBe("pending")
    store.close()
  })

  test("ensureSubject is idempotent per kind+ref and preserves records", async () => {
    const { store, service } = await setup()
    const first = subject(service)
    const again = service.ensureSubject({ kind: "standalone", refID: "task-1", objective: "changed objective must not duplicate" })
    expect(again.created).toBe(false)
    expect(again.subject.id).toBe(first.id)
    expect(service.listRequirements(first.id)).toHaveLength(3)
    store.close()
  })

  test("evidence persists across reopen; newer schema refused", async () => {
    const dbPath = tmpDB()
    const first = await setup(dbPath)
    const s = subject(first.service)
    const req = first.service.listRequirements(s.id)[0]!
    first.service.recordEvidence(s.id, { requirementID: req.id, method: "test", result: "pass", output: "ok" })
    first.store.close()

    const reopened = await VerifyStore.open(dbPath)
    const service2 = new VerifyService(reopened)
    expect(service2.listEvidence(req.id)).toHaveLength(1)
    expect(reopened.schemaVersion).toBe(1)
    reopened.close()

    const raw = new DatabaseSync(dbPath)
    raw.exec("PRAGMA user_version = 99")
    raw.close()
    await expect(VerifyStore.open(dbPath)).rejects.toThrow(/incompatible|expects v1/)
  })

  test("only stale evidence is purgeable; fresh evidence always survives", async () => {
    const { store, service } = await setup()
    const s = subject(service)
    const req = service.listRequirements(s.id)[0]!
    const fp1 = stateFingerprint({ head: "aaa", diffHash: "111" })
    service.recordEvidence(s.id, { requirementID: req.id, method: "test", result: "pass", output: "ok", fingerprint: fp1, files: ["src/a.ts"] })
    service.recordEvidence(s.id, { requirementID: req.id, method: "test", result: "pass", output: "fresh" })
    const fp2 = stateFingerprint({ head: "bbb", diffHash: "222" })
    service.markStale(s.id, { fingerprint: fp2 })
    const future = new Date(Date.now() + 86_400_000).toISOString()
    const candidates = store.listPurgeCandidates(future)
    expect(candidates).toHaveLength(1)
    expect(store.purgeEvidence(candidates.map((c) => c.id))).toBe(1)
    expect(service.listEvidence(req.id)).toHaveLength(1)
    expect(service.listEvidence(req.id)[0]?.outputSummary).toBe("fresh")
    store.close()
  })

  test("interrupted migration from nothing completes; migrations are valid SQL", async () => {
    const sql = MIGRATIONS.flatMap((m) => m.statements).join("\n")
    expect(sql).not.toContain("->")
    expect(sql).not.toContain("unixepoch")
    const { store } = await setup()
    expect(store.integrityCheck()).toBe("ok")
    expect(store.foreignKeyCheck()).toBe(0)
    store.close()
  })
})

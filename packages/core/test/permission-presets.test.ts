import { describe, expect, test } from "bun:test"
import type { Permission } from "@opencode/schema/permission"
import { evaluatePreset, intersectRules, PRESETS, presetForRole } from "../src/permission/presets.js"

const permissive: Permission.Ruleset = [
  { action: "*", resource: "*", effect: "allow" },
]
const restrictive: Permission.Ruleset = [
  { action: "*", resource: "*", effect: "allow" },
  { action: "edit", resource: "*", effect: "deny" },
  { action: "shell", resource: "*", effect: "deny" },
]

describe("permission presets", () => {
  test("review preset stays read-only even under a permissive parent", () => {
    const review = presetForRole("review")
    expect(evaluatePreset(permissive, review, "edit", "src/x.ts")).toBe("deny")
    expect(evaluatePreset(permissive, review, "read", "src/x.ts")).toBe("allow")
    expect(evaluatePreset(permissive, review, "shell", "rm -rf /")).toBe("deny")
    expect(evaluatePreset(permissive, review, "team.merge", "*")).toBe("deny")
    expect(evaluatePreset(permissive, review, "verify.run", "*")).toBe("allow")
  })

  test("child cannot exceed parent scope: preset allows are dropped when parent denies", () => {
    const dev = presetForRole("implementation")
    const rules = intersectRules(restrictive, dev)
    // Parent denies edit/shell: preset allow rules for them must be dropped,
    // and the engine decision must remain deny (no escalation via preset).
    expect(rules.some((r) => r.action === "edit" && r.effect === "allow")).toBe(false)
    expect(evaluatePreset(restrictive, dev, "edit", "src/x.ts")).toBe("deny")
    expect(evaluatePreset(restrictive, dev, "shell", "npm test")).toBe("deny")
    expect(evaluatePreset(restrictive, dev, "read", "src/x.ts")).toBe("allow")
  })

  test("explicit deny in a preset is never overridden by a broad parent allow", () => {
    for (const preset of Object.values(PRESETS)) {
      const rules = intersectRules(permissive, preset)
      for (const rule of preset.rules) {
        if (rule.effect !== "deny") continue
        expect(rules.some((r) => r.action === rule.action && r.resource === rule.resource && r.effect === "deny")).toBe(true)
      }
    }
  })

  test("development preset denies merge/purge/restore while allowing normal work", () => {
    const dev = PRESETS.development
    expect(evaluatePreset(permissive, dev, "edit", "src/x.ts")).toBe("allow")
    expect(evaluatePreset(permissive, dev, "shell", "bun test")).toBe("allow")
    expect(evaluatePreset(permissive, dev, "team.merge", "*")).toBe("deny")
    expect(evaluatePreset(permissive, dev, "team.purge", "*")).toBe("deny")
    expect(evaluatePreset(permissive, dev, "checkpoint.restore", "*")).toBe("deny")
    expect(evaluatePreset(permissive, dev, "audit.purge", "*")).toBe("deny")
  })

  test("restricted preset allows only local reading", () => {
    const restricted = PRESETS.restricted
    expect(evaluatePreset(permissive, restricted, "read", "a.ts")).toBe("allow")
    expect(evaluatePreset(permissive, restricted, "webfetch", "*")).toBe("deny")
    expect(evaluatePreset(permissive, restricted, "verify.run", "*")).toBe("deny")
    expect(evaluatePreset(permissive, restricted, "checkpoint.write", "*")).toBe("deny")
  })

  test("research preset allows read-only git shell but denies mutations", () => {
    const research = presetForRole("research")
    expect(evaluatePreset(permissive, research, "shell", "git status --short")).toBe("allow")
    expect(evaluatePreset(permissive, research, "shell", "rm -rf build")).toBe("deny")
    expect(evaluatePreset(permissive, research, "edit", "x")).toBe("deny")
  })
})

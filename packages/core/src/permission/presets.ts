export * as PermissionPresets from "./presets.js"

/**
 * CCcode permission presets (Stage 6): named rulesets layered onto the
 * existing OpenCode permission engine — never a parallel system.
 *
 * Presets are applied by *intersection* with the parent agent's rules
 * (`intersectRules`): deny rules always carry over, and allow rules are
 * kept only where the parent does not already deny. A child session can
 * therefore never gain authority its parent agent configuration does not
 * already grant, and reviewer/research presets remain read-only even if
 * the parent agent is broadly permissive. Session-level rules appended
 * by the caller evaluate last in the engine's override chain, so these
 * denies win over earlier broad allows for the same action/resource.
 */
import { Permission } from "@opencode/schema/permission"
import { PermissionPolicy } from "./policy.js"

export type PresetName = "readonly" | "research" | "development" | "review" | "autonomous" | "restricted"

export interface Preset {
  name: PresetName
  description: string
  rules: Permission.Ruleset
}

const allow = (action: string, resource = "*"): Permission.Rule => ({ action, resource, effect: "allow" })
const deny = (action: string, resource = "*"): Permission.Rule => ({ action, resource, effect: "deny" })

export const PRESETS: Record<PresetName, Preset> = {
  readonly: {
    name: "readonly",
    description: "Inspect files, search, and read the web; no modifications, commands, or privileged operations.",
    rules: [
      allow("read"),
      allow("grep"),
      allow("glob"),
      allow("webfetch"),
      allow("websearch"),
      allow("question"),
      deny("edit"),
      deny("shell"),
      deny("checkpoint.write"),
      deny("checkpoint.restore"),
      deny("checkpoint.clear"),
      deny("checkpoint.migrate"),
      deny("team.spawn"),
      deny("team.merge"),
      deny("team.purge"),
      deny("verify.run"),
      deny("verify.write"),
    ],
  },
  research: {
    name: "research",
    description: "Read-only inspection plus read-only git shell commands; no project modifications.",
    rules: [
      allow("read"),
      allow("grep"),
      allow("glob"),
      allow("webfetch"),
      allow("websearch"),
      allow("question"),
      // Deny-all-shell first; the read-only git allows below it win for
      // matching resources (last-match-wins in the permission engine).
      deny("shell"),
      allow("shell", "git status*"),
      allow("shell", "git log*"),
      allow("shell", "git diff*"),
      allow("shell", "git show*"),
      deny("edit"),
      deny("team.spawn"),
      deny("team.merge"),
      deny("team.purge"),
      deny("checkpoint.restore"),
      deny("checkpoint.clear"),
      deny("checkpoint.migrate"),
      deny("verify.run"),
    ],
  },
  development: {
    name: "development",
    description: "Read/write project files and run development commands; integration and destructive team actions stay gated.",
    rules: [
      allow("read"),
      allow("grep"),
      allow("glob"),
      allow("edit"),
      allow("webfetch"),
      allow("websearch"),
      allow("shell"),
      allow("checkpoint.write"),
      allow("checkpoint.read"),
      allow("checkpoint.resume"),
      allow("team.read"),
      allow("team.message"),
      allow("team.write"),
      allow("verify.run"),
      allow("verify.write"),
      allow("verify.read"),
      deny("team.merge"),
      deny("team.purge"),
      deny("checkpoint.restore"),
      deny("checkpoint.clear"),
      deny("checkpoint.migrate"),
      deny("audit.purge"),
    ],
  },
  review: {
    name: "review",
    description: "Inspect code and diffs, run approved checks, report findings; no editing or escalation.",
    rules: [
      allow("read"),
      allow("grep"),
      allow("glob"),
      allow("webfetch"),
      allow("question"),
      allow("verify.run"),
      allow("verify.read"),
      deny("edit"),
      deny("shell"),
      deny("team.spawn"),
      deny("team.merge"),
      deny("team.purge"),
      deny("team.write"),
      deny("checkpoint.write"),
      deny("checkpoint.restore"),
      deny("checkpoint.clear"),
      deny("checkpoint.migrate"),
      deny("audit.purge"),
    ],
  },
  autonomous: {
    name: "autonomous",
    description: "Normal implementation within workspace boundaries using agent/team infrastructure; consequential actions (merge, purge, restore) still require their own approvals.",
    rules: [
      allow("read"),
      allow("grep"),
      allow("glob"),
      allow("edit"),
      allow("webfetch"),
      allow("websearch"),
      allow("shell"),
      allow("checkpoint.write"),
      allow("checkpoint.read"),
      allow("checkpoint.resume"),
      allow("team.spawn"),
      allow("team.read"),
      allow("team.message"),
      allow("team.write"),
      allow("verify.run"),
      allow("verify.write"),
      allow("verify.read"),
      deny("team.merge"),
      deny("team.purge"),
      deny("checkpoint.restore"),
      deny("checkpoint.clear"),
      deny("checkpoint.migrate"),
      deny("audit.purge"),
    ],
  },
  restricted: {
    name: "restricted",
    description: "Minimal access: local reading only; everything sensitive requires explicit per-action authorization.",
    rules: [
      allow("read"),
      allow("grep"),
      allow("glob"),
      deny("edit"),
      deny("shell"),
      deny("webfetch"),
      deny("websearch"),
      deny("checkpoint.write"),
      deny("checkpoint.restore"),
      deny("checkpoint.clear"),
      deny("checkpoint.migrate"),
      deny("team.spawn"),
      deny("team.merge"),
      deny("team.purge"),
      deny("team.write"),
      deny("verify.run"),
      deny("verify.write"),
      deny("audit.purge"),
    ],
  },
}

/** Role → preset used when spawning team members / reviewers. */
export function presetForRole(role: string): Preset {
  switch (role) {
    case "research":
      return PRESETS.research
    case "review":
      return PRESETS.review
    case "coordinator":
      return PRESETS.autonomous
    case "testing":
    case "implementation":
    default:
      return PRESETS.development
  }
}

/**
 * Intersect a preset with a parent agent's ruleset for session creation:
 * every preset deny is kept; every preset allow is kept only when the
 * parent policy does not deny that action/resource. The result is meant
 * to be passed as session permissions, layered over the agent's own rules.
 */
export function intersectRules(parent: Permission.Ruleset, preset: Preset): Permission.Ruleset {
  const parentPolicy = PermissionPolicy.fromRules(parent)
  const kept: Permission.Rule[] = []
  for (const rule of preset.rules) {
    if (rule.effect === "deny") {
      kept.push(rule)
      continue
    }
    const verdict = PermissionPolicy.evaluate(parentPolicy, rule.action, rule.resource === "*" ? "*" : rule.resource)
    if (verdict.effect !== "deny") kept.push(rule)
  }
  return kept
}

/** Effective decision for action/resource under parent rules + preset (tests/diagnostics). */
export function evaluatePreset(parent: Permission.Ruleset, preset: Preset, action: string, resource = "*") {
  const policy = PermissionPolicy.fromRules(parent, intersectRules(parent, preset))
  return PermissionPolicy.evaluate(policy, action, resource).effect
}

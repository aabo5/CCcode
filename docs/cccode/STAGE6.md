# CCcode — Stage 6 Record (Security, Permissions and Audit Hardening)

**Date:** 2026-12-13
**Branch:** `cccode-stage-6` (from approved Stage 5 HEAD `c371354783`)
**Baseline tag:** `cccode-baseline-2.5.1` (preserved)
**Scope:** Stage 6 hardening on the existing permission engine. No Stage 7 work.

---

## 1. Security architecture

Control map (existing → hardened):

| Boundary | Existing control | Stage 6 addition |
|---|---|---|
| Tool execution | OpenCode permission engine (`Permission.assert` at leaf tools; catalog filtering by `options.permission`) | Permission **presets** intersected with parent agent scope for spawned sessions (team members, reviewers) |
| Model requests | Stage 2 plan + canary (+ Stage 3.5 generate/media centralization) | Re-verified incl. direct-resolver and reviewer paths; decisions mirrored to audit log |
| Inter-agent content | Stage 4 provenance framing + registered-session sender derivation | Structured provenance model (`@cccode/audit`): source/trust/transformed metadata + rendering helpers |
| Persistence | Separate DBs per concern with redaction at write (Stages 3–5) | Centralized audit DB (hash-chained, tamper-evident) recording consequential actions across all of them; checkpoint-save redaction gap closed |
| Recovery | Stage 3 planner (no blind replay) | Audit records for restore/clear/recovery approvals; retention purge preserves open/interrupted/referenced rows |
| Verification | Stage 5 gate + fingerprinted evidence | Audit records for runs/gates/reviews; denied `verify.run` proven to execute nothing |

Trust boundaries: system/developer/user instructions and local CCcode state
are trusted; tool output, web/MCP/terminal content, agent messages, reviewer
reports, persisted summaries, and evidence are untrusted data. No control
below grants authority from untrusted content.

## 2. Threat model

| Threat | Attacker capability | Surface | Impact | Existing protection | Stage 6 protection | Residual risk | Evidence |
|---|---|---|---|---|---|---|---|
| Prompt injection via files/web/tool output | Controls repo files, web pages, MCP responses, terminal output | Model context via read/grep/webfetch/shell outputs | Agent follows attacker instructions (edit/delete/exfiltrate) | Permission engine still gates consequential tools; goal objective escaping | Provenance framing for injected summaries/messages; presets limit member/reviewer blast radius; audit trail for detection | Textual framing is advisory to the model; a determined injection can still persuade the *agent* — permission denies are the hard boundary | Preset tests; provenance tests; team delivery tests |
| Malicious/compromised agent | One team member fully attacker-controlled | Team messaging, task claims, worktree | Sabotage own task, spam/phish lead & peers, claim others' work | Registered-session sender derivation; lead-only spawn/merge; ownership conflicts rejected | Preset scope intersection per member; audit records for spawn/messages/merge; sub-agent tool block | Member can still waste its own task budget; lead must review (approval-gated merge is the backstop) | Team spoof/isolation tests; merge lead-only tests |
| Agent impersonation | Model crafts messages with fake sender fields | Team tools | Peer/lead-trust abuse | Identity from registered session only (Stage 4) | Re-verified; audit actor is session-derived | Compromised session = compromised identity (same host trust) | Spoof/cross-team tests |
| Permission escalation (child > parent) | Child/reviewer session attempts privileged tools | Spawned sessions, reviewer sessions | Edit/run/merge beyond granted scope | Session permission rulesets; read-only role deny-edit | Presets **intersected** with parent agent rules: preset allows dropped where parent denies; denies always win | Parent agent config itself can be permissive — presets bound by it by design | permission-presets.test (deny precedence, no-escalation) |
| Credential theft via persistence | Secrets echoed in tool output/logs enter DBs | Checkpoint/team/verify/audit stores, logs | Later disclosure via UI/CLI/export | Stage 3–5 redaction at write | Checkpoint-save redaction gap closed; audit redaction+clamping at its boundary; CLI audit output redacted | Regex redaction is best-effort (novel formats can survive) — documented, not claimed complete | Canary tests in checkpoint/team/verify/audit suites |
| Unauthorized merge/integration | Member or prompt-injected lead merges unreviewed branch | team_merge | Bad code lands on main | Lead-only + confirm + proposal (Stage 4) | `team.merge` permission assert + audit record; head revalidation; checkpoint before merge | Lead session itself is the trusted approver (user-configured permissions apply) | Plugin merge tests (real git) |
| Unsafe recovery replay | Crash leaves uncertain side effects | Checkpoint journal | Duplicated destructive ops | Stage 3 planner classes (unsafe/unknown blocked) | Audit records for approvals; purge never touches open/interrupted rows | Planner honesty depends on journal completeness (intent vs started, Stage 3 limitation) | Planner matrix tests |
| Audit tampering | Local process/user edits audit.db | audit.db | Erased/forged history | — (new) | SHA-256 hash chain + WAL/IMMEDIATE appends; `cccode audit verify` detects edits/gaps. **Not** tamper-proof vs full-filesystem attacker (wholesale recompute possible) — documented | Determined local attacker can recompute a chain; mitigate by exporting/archiving audit.db externally (operational guidance) | Tamper test (row edit breaks chain at seq 1); concurrency test |
| DB corruption / interrupted writes | Crash mid-write, disk damage | All CCcode DBs | Lost/corrupt state | WAL + transactions + backups-by-design (Stage 3) | Integrity checks on open across stores; audit chain verification as corruption detector | Corrupt file may need restore from backup (operational) | Corruption/migration tests per store |
| Malicious project config | Untrusted repo supplies config | Config loading | Silent privilege grants | OpenCode config precedence (project < user < policy?) + managed policy guard (upstream) | Re-audited: presets never read project config to widen scope; spawn intersection uses agent rules only; env aliases fail closed for free-only | Upstream precedence semantics inherited unchanged | Config suites in core regression |
| Model-provider abuse (paid burn) | Agent/plugin routes around canary | Generate/resolver/media paths | Paid API spend | Stage 2 plan/canary + Stage 3.5 centralization | Re-audited all paths (§15); canary decisions audited | Exotic direct-AI-SDK plugin code is outside CCcode's boundary (plugins are trusted code) | Model-policy suites; no paid requests in tests |
| Background job abuse | UI/control surface cancels others' work | TUI background page | Unauthorized interruption | Runtime-supported controls only (navigate/inspect) | No new control surface added in Stage 6; ownership = session ownership in host data layer | Local single-user TUI trust model inherited | TUI suites green |

## 3. Permission architecture

Categories audited (existing control → Stage 6 status): file read/write/edit
and shell keep leaf `Permission.assert` (unchanged); git ops ride `edit`/
`shell` actions; web via agent rules; MCP tools via their registered
permission options; plugins load via host (unchanged); jobs/sessions via
session APIs (unchanged); checkpoint ops assert `checkpoint.*` (Stage 3);
team ops assert `team.spawn/merge/purge` + read/write/message catalog
permissions and identity checks (Stage 4, hardened §6); worktrees via
existing worktree API + branch preservation; verification commands assert
`verify.run` (Stage 5, proven fail-closed §18); reviews are read-only
sessions (§4 of Stage 5, preset-hardened now); config changes ride upstream
config system (unchanged). No bypass paths were found beyond the Stage 3.5
`Generate.text` fix (stabilization), which Stage 6 re-verified.

New permission actions introduced by earlier stages and retained:
`checkpoint.read/write/resume/restore/clear/migrate/purge`, `team.spawn`,
`team.merge`, `team.purge`, `team.read/write/message`, `verify.read/write/run`,
`audit.purge` (deny-by-default in presets; CLI purge is operator-invoked).

## 4. Permission presets

Defined in `packages/core/src/permission/presets.ts`, enforced purely
through the existing engine (`PermissionPolicy.evaluate`):

| Preset | Grants (intersected) | Denies |
|---|---|---|
| readonly | read/grep/glob/webfetch/websearch/question | edit, shell, checkpoint/team/verify writes & purge |
| research | readonly + read-only git shell (`git status/log/diff/show*`) | edit, team spawn/merge/purge, checkpoint restore/clear/migrate, verify.run |
| development | + edit, shell, checkpoint.write/resume, team read/message/write, verify.* | team.merge/purge, checkpoint.restore/clear/migrate, audit.purge |
| review | read/grep/glob/webfetch, verify.run/read | edit, shell, team write/spawn/merge/purge, checkpoint writes, audit.purge |
| autonomous | development + team.spawn | team.merge/purge, checkpoint.restore/clear/migrate, audit.purge |
| restricted | read/grep/glob only | edit, shell, web, checkpoint/team/verify writes, audit.purge |

Applied at session creation for team members (role presets) and reviewers
(review preset). Deny rules in presets are ordered to win (e.g. research's
shell deny precedes its git allows under last-match-wins).

## 5. Permission precedence

Tested semantics (permission-presets.test): explicit preset denies survive
any broad parent allow; child rules = parent ∩ preset (preset allows dropped
where parent denies — no escalation); reviewer sessions remain read-only
(edit deny + shell deny); user approval is per-assert (existing engine
reply scopes: once/always/reject per request, saved rules only where the
user explicitly saved them); legacy config behavior unchanged.

## 6. Agent identity and authorization

Identity is always derived from the runtime-registered session
(`TeamService.identify`: member session → member name/team; lead session →
`lead`; otherwise outsider). Parent-chain walks (depth 10) block
sub-agents of members from team tools and fail closed (unknown ancestors →
not a participant). Team spawn/merge/cleanup are lead-only *and*
permission-asserted at the tool boundary. Reviewer intake is bound to
plugin-spawned reviewer sessions per subject. Background sessions keep
their creating session's scope (no privilege gain on restart: scopes are
recomputed from agent+preset intersection at spawn; stored team rows carry
agent/role/worktree/base for audit).

## 7. Team security

- Spawn: lead-only identity + `team.spawn` assert + member/concurrent
  limits + preset-intersected session permissions + worktree isolation.
- Messaging: sender session-derived, per-recipient rows, cross-team denied,
  content redacted/clamped, delivery framed as untrusted (§9).
- Ownership: task claim atomic; overlapping in-flight files rejected;
  assignee-only completion (lead excepted).
- Integration: proposal + confirm + `team.merge` + head revalidation +
  checkpoint + clean abort (§5 of Stage 5 record).
- Cleanup/purge: `team.purge` assert; branches preserved before interrupts;
  worktree removal optional and never deletes branches.

## 8. Worktree boundaries

Guarantees: member sessions are location-bound to their worktree (tools act
there); branch ownership recorded (`cccode-team/<team>/<member>`,
`cccode-preserved/<member>`); base commit pinned at spawn; unexpected
target movement blocks merge; cleanup requires explicit flag + permission.
Limitations (honest): worktrees are *workspace* isolation, not an OS
security boundary — a shell tool with absolute paths can still reach the
host filesystem subject to the permission engine's external-directory
rules; symlink escapes are bounded by those same engine checks, not by the
worktree itself.

## 9. Provenance model

`@cccode/audit` `provenance.ts`: structured records {source type, source ID,
session, team, agent, tool, ref, trust, transformed, timestamp} with
rendering that delimits untrusted payloads, escapes closing tags, and states
no-authority explicitly. Applied at: team message delivery (Stage 4 framing,
now documented as provenance blocks), checkpoint compaction/resume injection
(header line: source=checkpoint_store, trust=untrusted_summary), reviewer
prompts (diff framed as untrusted code). Trust classes: system/developer/
user/config = trusted instruction sources; tool_output/external/agent/
summary/evidence/checkpoint = untrusted data. Labels are advisory metadata
for consumers, never proof of safety; the hard boundary remains permission
asserts at execution.

## 10. Prompt-injection protections

Layered: (1) permission engine still gates consequential tools regardless of
instruction-like content; (2) untrusted deliveries are framed with escaped
delimiters + no-authority notices; (3) summaries forwarded between agents
(team messages, checkpoint injection) retain provenance headers and are
labeled untrusted summaries; (4) compaction re-injects only DB-derived state
summaries with provenance headers, never raw teammate/tool text as
instructions; (5) audit trail makes injection-driven consequential actions
detectable after the fact. Residual: model-level persuasion remains possible
against an agent's judgment — mitigated, not eliminated (documented).

## 11. Secret management and redaction

Redaction (same pattern family) now covers: checkpoint journal inputs/
results/errors **and checkpoint save fields (gap closed)**, team messages/
tasks/results, verify evidence output, audit record fields (all clamped),
CLI audit display (stored redacted), plugin logs (IDs/paths only). Covered
canaries in tests: bearer/basic, sk-/ghp_/AKIA/JWT shapes, private keys, URL
userinfo passwords, key=value secrets, bare high-entropy tokens, nested JSON
keys, multiline keys. Limitations stated plainly: regex redaction cannot
catch every secret encoding (e.g. base64-encoded or split tokens, novel
provider formats); DBs are owner-only (0600 POSIX; Windows inherits profile
ACLs) as defense in depth.

## 12. Audit architecture

`@cccode/audit`: separate `audit.db`, append-only API (no update/delete
methods exposed), SHA-256 chain (`prev_hash` linkage, genesis `GENESIS`),
`BEGIN IMMEDIATE` appends (single unforked chain under concurrency —
tested), integrity check on open. Recorded events: permission asked/decided
(plugin event stream), team spawn/message/merge/cleanup, verification runs/
gates/reviews, checkpoint restore/clear/recovery approvals/purges,
model-policy canary blocks/fallbacks/unavailability (mirrored from the
service's existing KV audit), retention purges. Ordinary reads are not
recorded (noise control). Fields: seq, id, timestamp, category, action,
actor(+role), session/team, target, permission, decision, result, reason,
related ID, prev/hash. Writes are best-effort (audit failure never breaks
the audited operation; chain verification detects any resulting gaps).

## 13. Audit integrity

`cccode audit verify` runs SQLite `integrity_check` + full chain
recomputation (500 records ≈3.7ms). Tamper test: single-field edit breaks
verification at that seq. Honest limitation: a local attacker with write
access to the whole DB can recompute a valid chain — this is
tamper-evidence against accidental/corruption/partial tampering, not
cryptographic tamper-proofing; export audit.db off-host for stronger
guarantees (operational guidance).

## 14. Retention and purge

Planner (`planRetention`, pure): eligible iff older than window (default
90d/kind, configurable) **and** unreferenced **and** owner inactive.
Stores expose transactional, revalidating purge primitives:
checkpoint executions (completed/failed only, never open/interrupted),
team messages (delivered+read, terminal teams only), verify evidence
(stale only). Audit records are **never purged** by design; purge operations
themselves are audit-recorded. Surfaces: `checkpoint_purge` tool (dry-run
unless `confirm=true`, `checkpoint.purge` permission, referenced-by-unsafe-
plan rows preserved) and `cccode audit purge` (dry-run default, `--confirm`
to execute, prints eligibility + preserved counts). Interrupted purges roll
back via store transactions. Active sessions/worktrees/checkpoints/tasks are
never eligible.

## 15. Model-policy enforcement (re-verified)

All paths audited: session primary/title/compaction/generate-kind (plan +
canary per attempt), retries/subagents/background (same resolve), reviewers
(ordinary sessions), media/speech/transcription/decision (resolver canary),
stateless `Generate.text` (service assert, Stabilization fix), direct
resolver load (credential-resolution flows regression-checked — Poe suite
green). Production `CCCODE_FREE_ONLY=0` ignored on non-dev channels and
when `NODE_ENV != test` (service + resolver + generate all use the gated
helper); unknown/expired/unverified promotions ineligible; fallback cannot
skip the plan. No paid requests made in tests (fake catalogs/hosts).

## 16. Verification and background-task security

Verify: `verify.run` permission assert is fail-closed (denied ⇒ nothing
executes, no evidence — new test); reviewer intake restricted to spawned
reviewer sessions; stale evidence cannot pass gates; failed checks cannot be
laundered into success via messages (gate reads evidence rows only).
Background: sidebar/page are read-only derivations (no new control surface);
shell output is the owner's own terminal output, bounded (64KiB kept) and
ANSI-stripped; navigation goes through the existing router. No
pause/resume/retry controls are exposed because the runtime has no safe
generic semantics for them (documented Stage 5 decision, retained).

## 17. Configuration and data isolation

`CCCODE_*` precedence retained with legacy `OPENCODE_*` fallback; empty
values fail closed for free-only; DB path overrides are operator env only
(`CCCODE_*_DB`), defaults always under `<state>/cccode/`; legacy sibling
derivation requires the `cccode` basename (custom dirs skipped, documented);
project config cannot widen team/reviewer scopes (presets intersect with
agent rules, never with project-supplied grants); secrets are not copied by
migration (`auth.json` skipped, symlinks skipped, atomic no-overwrite
landing from Stabilization).

## 18. Security testing

New coverage this stage: permission-preset precedence/escalation (6),
denied `verify.run` execution (plugin), member merge/spawn refusal (plugin),
retention purge eligibility on all three stores, audit chain + tamper +
concurrency + read-only + canary redaction (10), provenance rendering/
escaping/trust classes. Pre-existing suites re-run as regression (§19→21).
Adversarial cases explicitly covered: spoofed senders, cross-team access,
self-review certification, stale-evidence reuse, unauthorized merge,
secret canaries in every persisted store, DB corruption/newer-schema
refusal (per-store suites).

## 19. Performance measurements

Host micro-benchmarks: audit record 0.48ms · chain verify (500) 3.7ms ·
audit query 1.6ms · (Stage 5: evidence 0.46ms, gate 1.8ms) · (Stage 4:
message 0.39ms). Permission preset intersection is evaluated once at spawn,
not per tool call. Audit writes occur only on consequential actions.
audit.db 340KiB after 500-record bench. No measurable penalty to ordinary
tool execution; security controls fail safe (best-effort audit, fail-closed
permissions/canary) if their infrastructure is unavailable — except audit,
whose absence is detectable via chain verification gaps.

## 20. Residual risks

1. Prompt injection can still persuade an agent's judgment; permission
   denies are the hard boundary, framing/audit are detection+mitigation.
2. Regex redaction is incomplete by nature (encoded/split secrets).
3. Hash chain is tamper-evident, not tamper-proof, vs full local access.
4. Worktrees are workspace isolation, not OS sandboxing.
5. Plugin code itself is trusted (host-loaded); a malicious plugin is out
   of scope (upstream trust model).
6. Retention purge of checkpoint executions trades history for bounded
   growth; 90-day default balances investigations vs storage.

## 21. Incident investigation guidance

`cccode audit list [--type|--session|--team|--actor]` → `cccode audit show
<seq|id>` → `cccode audit verify` (chain + sqlite integrity). Correlate:
permission records (asked/decided) → team actions (spawn/merge/cleanup) →
verify/checkpoint/model-policy records sharing session/team IDs. Export
`audit.db` off-host periodically for tamper-evident retention.

## 22. Rollback instructions

`git switch cccode-stage-5` or detach at `cccode-baseline-2.5.1`. Runtime:
presets are additive rulesets (removing the branchpoint restores prior
spawn behavior); audit.db/checkpoint/team/verify DBs are independent files —
delete any to disable that record system (core sessions unaffected).
Free-only enforcement rollback is intentionally not available at runtime in
production builds.

## Security matrix (operation → boundary → tests)

| Operation | Boundary | Verified by |
|---|---|---|
| Session model request | Stage 2 plan+canary per attempt | model-policy + model-free suites |
| Media/generate/reviewer requests | Resolver/generate canaries | generate + resolver suites |
| Shell/edit/network tools | Leaf permission asserts (upstream) | core permission/tool suites |
| Team spawn | lead identity + `team.spawn` + preset∩parent | team plugin tests, presets tests |
| Team message | registered sender, team isolation, redaction | team package spoof/isolation tests |
| Team claim/complete | membership + assignee + ownership + verify gate | team pkg + plugin tests |
| Merge | proposal + confirm + `team.merge` + head check + checkpoint | plugin merge test (real git) |
| Cleanup/purge | `team.purge` / `checkpoint.purge` / CLI confirm | plugin + retention tests |
| Verify run | `verify.run` assert, timeout, bounded capture | verify plugin denied-run test |
| Review evidence | spawned-reviewer intake only | verify plugin tests |
| Checkpoint restore/clear/resume-approve | `checkpoint.*` asserts + planner | checkpoint suites |
| Audit inspection | read-only store, redacted fields | audit CLI smoke + pkg tests |
| Retention purge | dry-run default, eligibility planner, transactional stores | purge tests (3 stores) + CLI smoke |

## Regression results (Stage 6)

Host: root check PASS (45 tasks), brand-check ✓, lint:changed ✓; new suites
green (audit 10, presets 6, verify plugin 3, team 22 pkg + plugin, checkpoint
35, goal 21). Linux container (Bun 1.4.4 + Node 24.16.0): core completes —
failures are the stabilization environmental set only (ripgrep download,
flock-as-root, supervisor timing, PID-1, parallel-load flakes proven by
isolated reruns); server 287✓/0✗; TUI 1838✓/0✗; audit/team/verify packages
10✓/22✓/12✓; CLI 461✓/28✗ all subprocess-load timeouts in the same
categories as Stabilization/Stage 4/5 container runs (counts fluctuate with
load; isolated auth rerun passes; Windows host 479✓/1✗ mktemp). Desktop and
gui-plugins untouched by Stage 6 files; prior results stand. Exact commands:
`bun install` → `bun run check` → per-package `bun run test` /
`bun run script/test.ts` from package directories (never repo root).

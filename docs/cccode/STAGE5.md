# CCcode — Stage 5 Record (Verification Pipeline and Background Task Experience)

**Date:** 2026-12-13
**Branch:** `cccode-stage-5` (from approved Stage 4 HEAD `bf9d77dfdc`)
**Baseline tag:** `cccode-baseline-2.5.1` (preserved)
**Scope:** Stage 5 only (F-12/F-13 verification + F-18 background TUI). No Stage 6/7 work.

---

## 1. Architecture

Two deliverables, both built on existing engines (no new scheduler/session
engine/task runtime):

- **Verification** — pure `@cccode/verify` package (requirements, evidence,
  gate, fingerprinting) + core plugin `verify_*` tools (permission-gated
  local check execution, independent reviewer sessions). Integrated into
  `/goal` completion and Stage 4 team task completion. Model requests made
  by reviewer/agents remain ordinary sessions under Stage 2 policy.
- **Background tasks** — built-in TUI plugin adapted from
  opencode-background-tasks (MIT): sidebar list + shell output panel +
  cross-session `/background` page, deriving tasks from existing session
  messages/finish notices and live data-layer statuses (event-driven
  Solid store; no polling except bounded shell-output paging while that
  panel is open, with cleanup).

## 2. Verification pipeline

Deterministic local extraction first (no LLM): checklist/imperative lines of
the user objective become *explicit* requirements (capped 20); agents may add
*inferred* requirements, always labelled as such — user-derivable truth is
never silently upgraded. Categories: functional, correctness, build, tests,
ui, api, performance, security, documentation, compatibility, other.
Methods: test, build, typecheck, lint, static, inspection, api, ui, manual,
agent_review — each requirement declares its method; `verify_run` infers a
method from the command when unspecified. Checks are chosen from the
objective/requirements and project inspection by the driving agent/lead
(`verify_run` never assumes a script exists: the command is explicit, run
only after the `verify.run` permission assert, with timeout + bounded
capture). Skipped/error/timeout evidence is stored and surfaced — never
counted as passing, never hidden.

## 3. Requirement model

States: `pending / in_progress / passed / failed / blocked /
needs_manual_review / not_applicable`. Only fresh passing evidence (or
recorded human approval after manual evidence) reaches `passed`; manual
evidence lands in `needs_manual_review`. Requirements record description,
category, method, mandatory flag, source (explicit/inferred), files,
dependencies, fail count, timestamps. Requirement/evidence changes are
event-logged (`verify_events`); subjects are idempotent per kind+ref.

## 4. Evidence model

Separate `verify.db` (Stage 3/4 conventions: WAL, busy_timeout,
`BEGIN IMMEDIATE`, forward-only migrations — v1 subjects/requirements/
evidence/events, integrity checks, 0600 POSIX, newer-schema refusal,
SQLite ≤3.39.4). Evidence stores: method, operation, result
(pass/fail/skipped/error), exit code, redacted ≤2000-char output summary,
SHA-256 of redacted output, session/job refs, code-state fingerprint, files,
stale flag, timestamp. No raw logs/payloads/conversations duplicated.
Retention: summaries are bounded by construction; no automatic deletion
(purging evidence could destroy recovery information — left to Stage 6/7 policy).

## 5. Completion gate

`evaluateGate` outcomes: `verified_complete`, `incomplete`,
`verification_failed`, `blocked`, `requires_manual_approval`.
Rules: any mandatory failed → failed; blocked or repair-exhausted (≥3
consecutive fails, configurable) → blocked with escalation reason; any
needs-manual-review → requires approval; any pending/in-progress → incomplete;
no mandatory requirements → incomplete (never vacuously complete);
all mandatory passed on fresh evidence → verified complete. Gate reasons are
requirement-level and user-inspectable via `verify_gate`/`verify_status`.
Failures never silently convert to success.

## 6. Code-state fingerprinting

Fingerprint = SHA-256 of {git HEAD, working-tree diff hash, untracked file
names} (plugin-computed per run/evaluation). Evidence carries the fingerprint
at execution. `markStale` invalidates evidence on fingerprint mismatch, or
when a changed file intersects the evidence's files; requirements supported
only by stale evidence reopen to pending. Old passing results are therefore
never reused after relevant changes (tested for both paths).

## 7. "/goal" integration

Extended, not replaced (`packages/core/src/plugin/goal.ts`):
- New goals auto-create a verification subject (kind `goal`, ref = goal ID)
  with requirements extracted from the objective.
- The existing judge loop now consults the gate before settling `complete`:
  non-verified outcomes convert the verdict to `continue` with gate reasons
  as the next step. Existing stall limits bound repair loops; gate-blocked
  goals escalate/pause through the same machinery instead of looping forever.
- Goals created before Stage 5 (no subject) keep judge-only completion —
  deliberate backward compatibility (documented in code).
- Goal test suites were adapted to the new contract by seeding passing
  evidence (same state `verify_run` produces) after creation; all 21 goal
  tests pass with the gate active.

## 8. Independent review

`verify_review` spawns a read-only reviewer session (`explore` agent,
`edit: deny` permission ruleset) with the subject objective, requirements,
and the redacted, truncated working-tree diff, framed as untrusted code
content. The reviewer must record per-requirement `agent_review` evidence
via `verify_record`; intake is restricted to sessions this plugin spawned
for that subject (implementers cannot self-certify reviews). Review depth is
caller-chosen (proportional: docs-only changes can skip it; nothing forces a
reviewer spawn). Reviewer model requests obey Stage 2 policy (ordinary
sessions). Findings are concrete summaries tied to requirements, never the
implementer's own claim.

## 9. Background task interface

Built-in TUI plugin `cccode.background` (adapted from
opencode-background-tasks, MIT):
- **Sidebar list** (existing `sidebar.content` slot): running shells and
  subagents launched from the current session, derived from tool-launch
  records + finish notices + live shell/session statuses. Running count in
  heading, elapsed durations, subagent current step (tool/thinking/writing/
  waiting/retrying), model + cost labels. Finished tasks linger 10s.
- **Shell panel** (`session.panel` slot): bounded, ANSI-stripped, redraw-aware
  follow-along output with keyboard scrolling; paging poll only while open.
- **`/background` page**: cross-session view — every root session's tasks
  plus running jobs (`data.job.list`: kind/title/status/progress/elapsed),
  grouped by session. Click subagent → its session; click shell → owning
  session (where its panel lives). Team tasks appear through their sessions;
  verification state is visible in-session via `verify_status` (no duplicate
  task graph was built).
- **Controls are only what the runtime supports**: navigate/open and output
  inspection. No fake pause/resume/retry is exposed (jobs/sessions have no
  safe generic pause; resume/retry semantics remain Stage 3/4 territory).
  Cancellation is never implied to undo side effects.
- Progress is shown only when the underlying job reports it
  (`progress/total/message`); otherwise actual state + latest activity.
  No invented percentages.

## 10. Event subscriptions

All live updates ride the existing TUI data layer (Solid store fed by server
events) and `data.on` shell created/exited events for the exited-shell
memory — zero polling for task state. Shell output uses bounded cursor
paging only while its panel is mounted (cleanup on unmount). Reconnects are
handled by the host data layer (sync-on-mount per root session on the page).

## 11. Stage 4 integration

- `team_tasks_complete` consults the gate when a `team_task` subject exists:
  incomplete/failed/blocked → completion refused with gate reasons (task
  unchanged); `requires_manual_approval` → task moves to `awaiting_review`
  (now meaningful: it cannot become completed until review evidence passes
  and the gate verifies); verified → completes as before.
- Subjects without verification subjects behave exactly as Stage 4
  (backward compatible). Integration proposals remain approval-gated;
  verification evidence is reachable from member sessions for the lead to
  cite. Team lifecycle/task graph untouched in the pure package.

## 12. Security model

- `verify_run`: `verify.run` permission assert (user/policy can deny/ask),
  explicit command string executed locally in the project directory, timeout
  kill, bounded capture, redacted+hashed storage. No shell-injection
  surface beyond the already-permissioned shell tool's model; commands are
  never constructed by the server from untrusted templates.
- Test/tool output, reviews, and diffs are untrusted: output is redacted
  before persistence/display summaries; reviewer prompts frame diffs as
  untrusted; reviewer sessions are edit-denied and cannot approve their own
  evidence class (only plugin-spawned reviewer sessions may record
  `agent_review`, and only for their subject).
- Cross-session/team access: verify tools are session-agnostic by design
  (subjects are explicit), but evidence operations require the subject to
  exist; team-owned data remains scoped by the Stage 4 identity checks.
  Stale-evidence reuse is impossible by fingerprint+file invalidation.
- Background UI displays redacted/bounded labels and outputs (existing
  64KiB kept-output window, ANSI stripped); no secrets are rendered beyond
  what the shell legitimately printed to the owning session.
- Stage 6 candidates (documented, not built): full provenance labels on
  injected diffs/reviews, permission presets for `verify.run`, evidence
  retention/purge policy, audit DB.

## 13. Configuration

Plugin options (clamped): `commandTimeoutMs` (default 600000, 5s–30min).
Verify limits (package defaults): maxRepairAttempts 3, maxOutputChars 2000,
maxRequirementsPerSubject 200. Env: `CCCODE_VERIFY_DB`. No config-file
schema changes (codegen still blocked on `rustfmt`); legacy config untouched.

## 14. Usage examples

Goal flow: `/goal ship the login fix` → subject auto-created → agent works →
`verify_run{subjectID, requirementID, command:"bun run check"}` /
`verify_record{…}` → judge done consults gate → complete only when verified.
Team flow: `verify_start{kind:"team_task", refID, teamID, objective}` →
checks/reviews recorded → `team_tasks_complete` passes the gate or parks in
`awaiting_review`. Terminal: `cccode team status` (unchanged); TUI:
`/background`, sidebar list, shell panel.

## 15. Testing results

New suites:
- `@cccode/verify` (11✓): extraction, gate outcomes (incomplete/pass/fail/
  escalate/blocked/skipped/error/manual-approval), redaction canaries,
  stale invalidation (fingerprint + file overlap), idempotent subjects,
  reopen persistence, newer-schema refusal, migration SQL floor.
- Core plugin (`verify.test.ts` 2✓): tool registration, start→run(pass)→
  run(fail)→run(pass)→gate flow with real local commands, permission
  assertions, output canary redaction; manual→approval gate, reviewer
  spawn shape (explore + edit-deny), reviewer-only `agent_review` intake.
- Goal suites adapted to evidence-gated completion: **21✓** (goal +
  goal-watchdog) with gate active.
- TUI derivation (`background-tasks.test.ts` 5✓): launch derivation,
  finish-notice resolution, linger expiry, failure states, step derivation,
  output readability/capping.

Full verification (Linux container Bun 1.4.4 + Node 24.16.0; Windows
spot-checks); exact commands in §17 note:

| Suite | Result |
|---|---|
| Root `bun run check` (44 tasks) | **PASS** host + Linux |
| brand-check / lint:changed | **PASS** |
| `@cccode/verify` + `@cccode/team` | **PASS** 11✓ + 21✓ (host + Linux) |
| Core targeted (verify plugin, goal×21, checkpoint, team plugin, location-layer) | **PASS** |
| Core full (Linux) | Completes; normalized failures = stabilization environmental set (ripgrep download, flock-as-root, supervisor timing, PID-1) + 2 isolated-rerun passes (snapshot, execute-durable) proving parallel-load flakes. No Stage 5 failures. |
| Server (Linux) | **PASS** 287✓/0✗ |
| TUI (Linux) | **PASS** 1838✓/0✗ (incl. new background tests) |
| CLI (Linux) | 477✓/12✗ — same container subprocess-timeout categories as stabilization (server lifecycle, run stdin/signal); auth isolated rerun 12✓ in stabilization; Windows host 479✓/1✗ mktemp. |
| Desktop / gui-plugins | Untouched by Stage 5 files; stabilization results stand. |

No paid API requests in any test (fake catalogs/hosts; local commands only).

## 16. Performance measurements

Host micro-benchmarks: extraction 0.026ms · recordEvidence 0.46ms ·
gate evaluation (20 requirements) 1.83ms · markStale 1.15ms.
verify.db 344KiB after bench. Reviewer spawn cost is ordinary session
creation (existing machinery). Background derivation is memoized over the
existing Solid store; the only timer is the 1s clock for elapsed labels
(upstream pattern) and bounded shell-output paging while open.

## 17. Known limitations

1. Goal gate applies to goals created after Stage 5; pre-existing goals keep
   judge-only completion by design (recorded in code).
2. Requirement extraction is deterministic-keyword based — nuanced objectives
   may need `verify_add_requirement` curation by the agent/lead. No LLM
   extraction (deliberate: local, free, predictable).
3. `verify_run` executes the caller's command string (permission-gated);
   command *selection* intelligence (targeted vs full regression) lives in
   prompts/tools descriptions, not a planner engine — bounded repair loops
   are enforced by fail counts + goal stall limits.
4. Background controls are limited to navigate/inspect/output: the runtime
   has no generic job pause/resume, and retry safety belongs to Stage 3/4
   flows rather than a UI button (documented in §9).
5. `/background` aggregates root sessions whose messages have been synced;
   very large session counts load lazily per root on page open.
6. Evidence retention is bounding-by-construction only; purge policy is
   Stage 6/7.
7. Hosted Linux CI still pending authorization; container results above are
   the equivalent local evidence (commands: `bun install`, `bun run check`,
   per-package `bun run test` / `bun run script/test.ts` from package dirs).

## 18. Rollback instructions

`git switch cccode-stage-4` (pre-Stage-5) or detach at
`cccode-baseline-2.5.1`. Runtime: delete `<state>/cccode/verify.db`
(recreated empty; goals/teams/checkpoints unaffected — goal completion
falls back to judge-only for subject-less goals, team completion to
Stage 4 behavior). TUI background plugin is additive; removing the branch
restores the prior sidebar exactly.

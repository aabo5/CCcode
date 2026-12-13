# CCcode — Stage 3 Record (Checkpoints and Task Recovery, F-07–F-09)

**Date:** 2026-12-13
**Branch:** `cccode-stage-0` (continued)
**Baseline tag:** `cccode-baseline-2.5.1` (preserved)
**Scope:** Stage 3 only, plus the required Stage 2 security hardening. No Stage 4–7 features.

---

## 0. Stage 2 security hardening (done first, committed separately)

`3140e3e6a8 fix(core): restrict free-only bypass to dev and test builds`

- `CCCODE_FREE_ONLY=0` is now honored only on `local`/`dev` channels or when
  `NODE_ENV=test`. Production builds (any other/unknown channel, including the
  media-model resolver path) ignore the variable, log a warning, and record
  `freeOnlyDisableIgnored` in diagnostics.
- The `ModelPolicy` service re-checks the App channel at layer build, so even
  an explicit `layerWith({ freeOnly: false })` cannot disable the canary in a
  production build.
- Baseline test harnesses (core `script/test.ts`/`test/preload.ts`, tui/cli
  preloads) set `NODE_ENV=test` alongside the existing opt-out; dedicated
  strict policy tests are unchanged and still pass. The Stage 2 record's
  runtime-rollback note was corrected accordingly.

## 1. Architecture and implementation summary

OpenCode remains the only execution engine. Stage 3 adds, inside
`packages/core`:

- **`src/checkpoint/`** — the durable checkpoint core, ported from
  checkpoint-orchestrator (MIT, Copyright 2026 Evan) and extended:
  - `types.ts` — checkpoint payload (unchanged upstream shape), journal and
    resume-plan types, the five side-effect classes.
  - `schema.ts` — forward-only migrations v1–v3 (`PRAGMA user_version`).
  - `store.ts` — synchronous SQLite store over the platform built-in driver
    (`node:sqlite`, falling back to `bun:sqlite`; inert where neither exists,
    e.g. workerd). WAL, `busy_timeout`, `BEGIN IMMEDIATE` transactions with
    savepoint nesting, integrity checks, owner-only file permissions.
  - `service.ts` — save/load/status/snapshot/restore/clear, prompt tick,
    compaction handling, journal API, interruption handling, boot scan,
    diagnostics. (Upstream's legacy-JSON import and project-tree handoff
    files were deliberately not ported: `checkpoint.db` is authoritative,
    and injecting into the working tree would duplicate state into the repo.)
  - `classify.ts` — side-effect classification + idempotency keys.
  - `redact.ts` — centralized secret redaction applied before persistence.
  - `planner.ts` — pure, deterministic safe-recovery planner.
- **`src/plugin/checkpoint.ts`** — built-in internal plugin (registered in
  `plugin/internal.ts` beside goal) wiring tools and hooks through the
  existing plugin APIs: `execute.before/after` journaling, `prompt` task-start
  and periodic boundaries, `compaction` snapshot + injection, `context`
  one-time resume-context injection, execution-event interruption handling,
  and a per-project boot scan that persists resume plans. Storage failure
  leaves the plugin inert with an error from its tools; journal failures are
  logged and swallowed so observation can never fail a tool call.

## 2. Database schema and migrations

Separate database at `<state>/cccode/checkpoint.db` (override:
`CCCODE_CHECKPOINT_DB`). The core OpenCode database schema is unchanged.

| Version | Contents |
|---|---|
| v1 | `projects`, `sessions`, `checkpoints`, `snapshots` (payload JSON), `session_runtime`, `migrations` (upstream schema) |
| v2 | Drops the over-strict `UNIQUE(directory)` on projects (upstream fix) |
| v3 | `tool_executions` (journal: execution id, session/project, tool, agent/message, state, side-effect class, idempotency key + verified flag, compensation strategy, redacted input/result summaries + SHA-256 hashes, redacted error, approval state, started/updated/completed timestamps, indexes) and `resume_plans` (classification, serialized plan, checkpoint timestamp) |

Migrations run forward-only inside one `BEGIN IMMEDIATE` transaction that
re-reads `user_version` under the write lock, so an interrupted upgrade (or
two processes opening a new database simultaneously) leaves the previous
version intact for the next open; a database newer than v3 is refused.
SQL stays within SQLite 3.39.4 (asserted by test: no `->`, `unixepoch()`,
`jsonb`, `string_agg`, `concat(`).

Checkpoint creation boundaries: first prompt of a session (task start,
minimal checkpoint with the redacted objective), explicit
`checkpoint_save`, periodic prompt cadence (change-detected), before
compaction (snapshot), before risky tools (pre-risk snapshot, rate-limited,
only when a checkpoint exists), interruption/failure events (boundary note +
uncertain marking), and boot scan. Snapshots are pruned to the newest 10 per
session (newest pre-restore snapshot always retained as the undo point).

## 3. Checkpoint tools and permissions

Ten built-in tools (the upstream eight, adapted, plus journal history and
resume planning). Mutations assert `checkpoint.*` actions through the
existing permission engine; reads use whole-tool catalog filtering via the
`checkpoint.read` permission option and only ever touch the caller's own
session state.

| Tool | Permission | Purpose |
|---|---|---|
| `checkpoint_save` | `checkpoint.write` | Create/update task state; optional named snapshot |
| `checkpoint_load` | `checkpoint.read` | Full current checkpoint |
| `checkpoint_status` | `checkpoint.read` | Exists/updated/status/counts/journal size/open ops/recovery class |
| `checkpoint_list` | `checkpoint.read` | Snapshots newest-first |
| `checkpoint_load_snapshot` | `checkpoint.read` | Inspect one snapshot (read-only) |
| `checkpoint_history` | `checkpoint.read` | Tool-execution journal review |
| `checkpoint_resume` | `checkpoint.resume` | Plan recovery, persist it, inject context into the same session (synthetic notice visible in transcript) |
| `checkpoint_restore_snapshot` | `checkpoint.restore` | Promote a snapshot (pre-restore undo snapshot taken first) |
| `checkpoint_clear` | `checkpoint.clear` | Delete this session's checkpoint/snapshots/journal/plans |
| `checkpoint_migrate` | `checkpoint.migrate` | Storage diagnostics (path, schema version, integrity, journal mode) |

## 4. Side-effect classification

Classes exactly: `read_only`, `idempotent`, `compensable`, `unsafe`,
`unknown` (default for anything unrecognized; treated as unsafe).

- Built-ins: `read/grep/glob/webfetch/websearch/classify/question/wait/cancel/skill`
  → `read_only`; `write/edit/patch` → `compensable` with an explicit
  inspect-and-reconcile strategy; `todowrite` → verified `idempotent` with a
  deterministic key (SHA-256 of tool + canonical input); `subagent`,
  `generate_image/video` → `unknown`.
- `shell`: read-only command prefixes (`git status`, `ls`, …) → `read_only`;
  known mutators (`mkdir`, `git commit`, …) → `compensable` with an explicit
  inspect-working-tree strategy; destructive patterns anywhere (`git push`,
  `rm -rf`, `kubectl delete`, …) → `unsafe`; anything else or compound →
  `unknown`.
- Plugin/MCP tools: a declared idempotent hint is recorded as `idempotent`
  but **unverified** — hints are claims, not verification.
- The Code Mode `execute` wrapper and `checkpoint_*` tools are not journaled
  (inner calls are journaled individually; checkpoint tools would recurse).

## 5. Crash recovery behavior

Journal states: `intent` (recorded at `execute.before`) → `completed` /
`failed` at `execute.after`; boot scan and interruption events convert
still-open rows to `interrupted`. Duplicate starts with the same execution
ID are no-ops; terminal states are sticky. This distinguishes completed,
failed, never-confirmed (intent/running with no result — the tool may not
have started, and the journal honestly cannot prove more), and uncertain.

Planner rules (pure, deterministic; persisted per session at boot scan,
on interruption, and on demand):

- `completed` → done, never replayed.
- `read_only` with no result, or `failed` → may repeat if still needed.
- Verified `idempotent` → may repeat with the same input/key only.
- Unverified `idempotent` → `confirm_before_retry`.
- `compensable` → `inspect_first` with its recorded strategy; without a
  strategy → `blocked`. Failed compensable calls also inspect first.
- `unsafe`/`unknown` with no result (or failed, where absence of effects is
  unproven) → `blocked`; a recorded user approval (via
  `checkpoint_resume`, permission-gated) downgrades to
  `needs_confirmation` with inspect-first — never to safe replay, and
  `denied` stays blocked.
- Overall: `blocked` if any action is blocked, else `needs_confirmation`
  if any inspect/confirm action exists, else `safe`.

Recovery never replays anything and never claims an interrupted task
completed. `checkpoint_resume` injects the planner's structured context
(objective, completed/next/blockers, uncertain operations with IDs and
reasons) as a visible synthetic message into the **same session**; the
context hook re-injects a persisted plan once (deduplicated by fingerprint)
when a session with unresolved operations next runs. Original session
history and identity are preserved; there is no second engine or loop.

## 6. Compaction integration

- `compaction` hook: snapshots the live checkpoint (always, bounded by
  pruning), then injects checkpoint JSON (deduplicated by content
  fingerprint) **plus** the recovery plan context whenever executions are
  uncertain — so compaction cannot erase essential recovery information.
  Synthesized placeholder checkpoints are never injected (they carry no
  real progress), matching upstream.
- After compaction, the `context` hook injects any persisted unresolved
  plan once per fingerprint. The whole conversation is never duplicated:
  injection is the compact checkpoint JSON (capped at 20k chars) plus the
  concise plan text.

## 7. Security and redaction

- All persisted inputs/results/errors pass `redact.ts` first: secret-looking
  keys, `Bearer`/`Basic` schemes, known token shapes (`sk-…`, `ghp_…`,
  `AKIA…`, JWTs), private-key blocks, URL userinfo passwords, `key=value`
  secret pairs, and bare high-entropy tokens echoed in free text.
- The journal stores redacted summaries (≤2000 chars) and SHA-256 hashes of
  canonical input/result rather than payloads; the checkpoint payload keeps
  only task-state fields.
- Canary tests assert unique secret strings appear nowhere in persisted
  rows (inputs, results, errors). Database files are owner-only (0600)
  where the platform supports it.
- Redaction is a best-effort filter, documented as such — not a proof of
  absence.

## 8. Verification (this Windows host; Bun 1.4.4 / Node 24.16.0)

| Check | Result |
|---|---|
| Security hardening tests (`model-policy.test.ts`) | **PASS** 6/6 (production ignores disable, dev/test retains it) |
| `test/checkpoint.test.ts` | **PASS** 30/30 — migrations (incl. interrupted v1→v3 upgrade, newer-schema refusal), corruption refusal, transaction rollback, restart persistence, session isolation, journal duplicate prevention + terminal stickiness, redaction canaries, classification table, planner matrix + determinism, crash-before-result boot scan with approval downgrade, compaction surface, two-connection concurrency, two-process sequential writes |
| `test/plugin/checkpoint.test.ts` | **PASS** 5/5 — tool registration, `checkpoint.*` permission assertions, journal hooks, pre-risk snapshots, task-start prompt boundary, resume synthetic injection, compaction system injection, diagnostics |
| Goal + internal-flag plugin tests | **PASS** 18/18 (checkpoint plugin loads inside the full internal-plugin harness) |
| `test/plugin/session-compact.test.ts` | **PASS** 2/2 |
| `test/session-compaction.test.ts` | 54 pass / **1 fail = pre-existing Stage 1 brand expectation** (`x-opencode-client: "opencode"` vs `cccode` at line 731; identical at Stage 2 head `3919e642f7`, untouched by Stage 3) |
| `bun run check` | **PASS** (42 tasks) |
| `packages/server` full | **PASS** 279 pass, 9 skip, 0 fail |
| `packages/cli` full | 479 pass, 19 skip, **1 fail = host baseline** (`mktemp` missing on Windows; the 10 upgrade-fixture timeouts from Stage 2 did not recur this run) |
| `packages/tui` full | 1811 pass, 15 skip, **9 fail = host baseline** (identical symlink-`EPERM` set) |
| `packages/core` full suite | **Incomplete on this host** — Bun watcher segfault, identical to Stage 0–2 baselines; targeted suites above pass. Linux CI remains the merge gate. |

Test-environment note: all Stage 3 tests use temporary databases and mocked
tools/hosts; no real user data was touched, and no destructive recovery
operation was ever executed (the planner executes nothing by design).

## 9. Performance and storage impact

- One journal row per (non-checkpoint, non-Code-Mode-wrapper) tool call:
  a redacted summary (≤2000 chars) plus two hashes and metadata — no
  conversation duplication, no raw payloads.
- Checkpoints are one row per session; snapshots pruned to 10 per session
  by default (each ≤ ~50KB of task-state text by construction).
- Journal writes are single-row transactions on the observational hook
  path; checkpoints write only on real content change (change-detected),
  so periodic triggers do not churn `updatedAt`.
- No new runtime dependency; no core-DB schema change; no TUI changes
  (recovery visibility is via the transcript synthetic notice and
  `checkpoint_status`, per the "keep the original TUI design" constraint).

## 10. Known limitations and risks

1. **Intent vs started is unprovable from hooks alone.** `execute.before`
   is the journal point; a crash between it and the tool's first effect
   leaves an `intent` row whose outcome is honestly "unknown". The planner
   treats it conservatively by side-effect class.
2. **Shell classification is heuristic** (prefix/pattern based). Unknown
   shells classify `unknown` → blocked on uncertainty, which is safe but
   can over-block; users inspect and approve via `checkpoint.resume`.
3. **Redaction is best-effort.** Novel secret formats can survive textual
   filtering; summaries are truncated and payloads are never stored, which
   bounds exposure.
4. **No dedicated TUI/CLI checkpoint surface.** Status is visible through
   tools and the resume synthetic notice; a server API + TUI panel would
   need protocol/codegen work (still blocked on absent `rustfmt`) and is
   left to later stages.
5. **Workerd** has no built-in SQLite driver for a separate file database:
   the plugin registers its tools (which report storage unavailable) but
   no hooks — inert by design, no crash.
6. **Multi-Location boot scans** are scoped per project; a second
   Location's scan could mark this Location's in-flight rows interrupted,
   but settle-on-completion still applies and plans are recomputed on
   demand, so the worst case is a stale plan, never a replay.
7. **Hosted Linux CI not run** (push still disabled); full core suite +
   cross-OS regression remain the merge gate.

## 11. Rollback

Tag `cccode-baseline-2.5.1` preserved. Stage 3 commits sit on
`cccode-stage-0` above Stage 2 (`3919e642f7`); reverting the Stage 3 range
restores Stage 2 + hardening, and reverting `3140e3e6a8` restores the
original Stage 2 bypass behavior (not recommended). Runtime rollback
without code change: delete/rename `<state>/cccode/checkpoint.db` — the
plugin recreates it empty on next start; core sessions are unaffected
because storage is fully separate. All research repositories remain
clean/unmodified; nothing pushed/published/released.

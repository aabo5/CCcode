# CCcode — Stabilization Record (Stages 0–3 verification)

**Date:** 2026-12-13
**Branch:** `cccode-stabilization` (created from Stage 3 HEAD `311dae0ec3`; no history rewritten)
**Baseline tag:** `cccode-baseline-2.5.1` → `1bd6c99484c787138ee5055d111d6cd1f4b83e9e` (preserved)
**Scope:** verification and defect fixing only. No new features; Stage 4 not started.

---

## 1. Repository integrity results

- CCcode clone on `cccode-stage-0` at `311dae0ec3`, clean tree, before branching.
  Stage 0 (`1ffc741872` lineage), Stage 1 (`53002b5c35`…`323d6f96fd`), Stage 2
  (`a3e2f9e7e1`…`3919e642f7`), Stage 3 (`3140e3e6a8`…`311dae0ec3`) commits all
  present in order; rollback tag resolves to the original OpenCode 2.5.1 commit
  `1bd6c99484`.
- All nine research repositories verified clean at their recorded heads
  (opencode `1bd6c99484`, checkpoint-orchestrator `26becb2c82`, opencode-ensemble
  `f52c2af419`, opencode-resume-checkpoint `83245f41`, opencode-model-router
  `38679b61`, oh-my-openagent `1ec5efba`, Zoo-Code `18e05e133`, background-tasks
  `122738a9`, agent-memory `fa796e04`). No accidental changes to any of them.
- Remotes still fetch-only (`research` → local path, `upstream` → GitHub) with
  push URLs disabled (`no-push://disabled-stage0`). Nothing pushed/published.
- No real user OpenCode/CCcode data was read or modified by tests: every suite
  ran with temp homes/XDG roots (core harness) or in the Linux container below.

## 2. Branch, HEAD, and commit information

Stabilization commits on `cccode-stabilization` (above `311dae0ec3`):

| Commit | Summary |
|---|---|
| `69a24e454c` | test(core): expect cccode client header after stage 1 rebrand |
| `ccea977a42` | test(core): expect cccode user-agent slug after rebrand |
| `2a20afc077` | test(core): align log, path, and user-agent expectations with rebrand |
| `f429163e3d` | fix(core): canary chat models at the central resolver boundary |
| `5ba8b117a0` | fix(core): scope the generate-text canary to the generate service |
| `a02da01fcb` | fix(cli): make legacy migration landing atomic no-overwrite |
| `ea0eda1c08` | test(core): include checkpoint tools in location tool snapshot |

(Plus this record and the CI trigger update.)

## 3. All fixes made

1. **Stale brand expectations (the known `session-compaction` failure, root-caused).**
   The `x-opencode-client` header value is `app.name`; Stage 1 intentionally
   brands it `cccode` (header *name* unchanged for wire compatibility, like the
   retained internal `@opencode/*` names). Fixed the same defect class wherever
   Linux surfaced it: `session-compaction.test.ts`, `session-title.test.ts`,
   `session-runner.test.ts` (header), `app.test.ts` (user-agent slug),
   `logging.test.ts` (log filenames), `preload.test.ts` + `preload.ts` +
   `script/test.ts` (branded XDG roots; test-env config-dir override now points
   at `.config/cccode` so it agrees with `Global.Path.config` again),
   `provider-opencode.test.ts` (Console user-agent). Verified each against the
   implementation before changing; legacy identifiers that are still correct
   (provider IDs, ACP `_meta` keys, fixture OAuth client IDs, wire header names)
   were left untouched.
2. **Paid-canary bypass in `Generate.text` (security defect, §6).** Stateless
   text generation resolved chat models via `ModelResolver.resolve` directly,
   outside the session runner's plan/canary. It now asserts free-only
   eligibility (catalog entry or resolved cost) before building any request,
   using the policy service audit when composed. An initial central-resolver
   placement was narrowed after Linux showed it broke provider
   credential-resolution flows that construct resolver models with placeholder
   pricing in subprocesses (Poe OAuth suite); both commits are preserved.
3. **Legacy migration overwrite race.** `exists()`-then-`rename()` could
   overwrite a destination created concurrently, breaking the copy-only
   never-overwrite guarantee. Files now land via hardlink (atomic `EEXIST` →
   counted skipped-existing) with rename fallback.
4. **Location tool snapshot.** `location-layer.test.ts` enumerates built-in
   direct tools per Location; Stage 3's ten `checkpoint_*` tools are now listed
   (both locations expose the same set, preserving the isolation assertion).

No other code changes. In particular, no test exclusions, no weakened
assertions, no new features.

## 4. Complete Linux test results

Hosted CI was **not** run (push remains disabled/prohibited). Equivalent Linux
execution was performed in a local Docker container instead:
`oven/bun:1.4.4` (Debian 13) + Node `v24.16.0` tarball + git 2.47.3, source from
`git archive HEAD`, `bun install` (3 postinstalls blocked by Bun's trust policy:
ast-grep, parcel-watcher, sharp — noted where relevant). Exact commands are in
§12. The container runs as root with `sleep infinity` as PID 1; failures caused
by that are identified as such (and cross-checked against the pristine baseline
tree in the identical container).

| Suite (command) | Result |
|---|---|
| Root `bun run check` (lint + typecheck, 42 tasks) | **PASS** |
| `bun run brand-check` | **PASS** |
| `bun run lint:changed` (host git tree) | **PASS** 0 problems (in-container it cannot run: tar extract has no git refs) |
| Core: `cd packages/core && bun run script/test.ts` | Ran to completion (the Windows-host segfault does not occur). Shard summaries: 3270✓/26 skip/13✗ (3309), 3250✓/226 skip/2✗ (3478), 2152✓/93 skip/15✗ (2260). Normalized unique failures are exactly the baseline-environmental set below — pristine OpenCode 2.5.1 in the same container fails the identical set (29 unique), plus one PluginSupervisor timing variant that flips between runs. |
| Server: `cd packages/server && bun run test` | **PASS** 176✓/1 skip/0✗ + 111✓/0✗ |
| CLI: `cd packages/cli && bun run test` | 482✓/10 skip/**7✗** — server-process lifecycle tests time out under container PID 1 (`sleep`); the identical test fails on the pristine baseline in the same container (verified), and passes on the Windows host. Environmental. |
| TUI: `cd packages/tui && bun run test` | **PASS** 1833✓/2 skip/0✗ (Windows symlink-`EPERM` failures absent on Linux) |
| Desktop: `cd packages/desktop && bun run test` | **PASS** 599✓/7 skip/0✗ |
| GUI plugins: `cd packages/gui-plugins && bun run test` | 2134✓/2 skip/**20✗** — all pinned-Electron tests; the container has no Electron runtime/display (postinstall blocked). Environmental; suite is fully green on the Windows host. |
| Util: `cd packages/util && bun run test` | **PASS** 214✓/0✗ |
| Model-policy (pure): `cd packages/model-policy && bun run test` | **PASS** 16✓/0✗ |
| Brand: `cd packages/brand && bun run test` | **PASS** 8✓/0✗ |

Baseline-environmental core failures (identical on pristine 2.5.1 in-container):
ripgrep/search-tools suites (runtime ripgrep binary download from GitHub fails
in the container), `flock` unwritable-root tests (running as root ignores
permissions), PluginSupervisor 24h-refresh timing tests (30s timeouts under
container load), process-descendant kill test (container PID 1 semantics).
None are CCcode defects; none were excluded — they are reported here in full.

Windows-host spot checks of the fixed areas also pass: session-compaction +
session-title (81✓), session-runner (282✓), logging/preload/provider-opencode
(70✓), provider-poe + generate + model-resolver + model-policy (130✓),
location-layer (18✓/5 skip), cli migrate (4✓).

## 5. Cross-stage compatibility results

- **Rebranding:** `cccode` launches (Stage 1/2 binary smoke; CLI help verified);
  legacy `opencode`/`opencode2` bin aliases intact (brand tests 8✓);
  legacy config discovery preserved and exercised by core config suites;
  `CCCODE_*` env wins with `OPENCODE_*` fallback; migration remains copy-only,
  never-overwrite (now atomic), auth-skipping, symlink-skipping, idempotent
  (cli migrate tests ✓ Windows + Linux); TUI unchanged and fully green on Linux.
- **Free-model intelligence:** unknown-cost (`cost: []`) and paid models
  ineligible, expired promotions ineligible, deterministic ranking — pure
  policy suite 16✓ and core `model-policy`/`model-free` suites green on Linux;
  cross-provider fallback preserves context and pre-output-only advancement is
  covered by runner suites (282✓); cooldown/health covered by policy tests.
- **Checkpoints:** persistence across restart, journal recording, redaction
  canaries, planner matrix, boot-scan recovery, compaction preservation, and
  concurrent writers covered by `checkpoint.test.ts` (30✓) +
  `plugin/checkpoint.test.ts` (5✓), both green inside the Linux core run;
  session isolation verified by the updated location-layer test (§3.4).

## 6. Paid-request canary verification

Paths audited end-to-end (all coverage is by construction + suites, with fake
catalogs only — **no real paid API request was made**):

- Session requests (primary/title/compaction/generate-kind, retries,
  subagents, background sessions): `SessionRunnerModel.resolve` builds the
  free-only plan and asserts eligibility on every attempt → blocked before any
  request is built; advancement only pre-output.
- Media/decision/transcription/speech: `ModelResolver.loadMedia` refuses
  non-verifiably-free catalog entries in strict mode.
- Stateless `Generate.text`: previously bypassed pin 1; now asserts eligibility
  in the generate service (§3.2). This was the one genuine bypass found.
- Tool-internal model picks (classify → decisions, image/video generation) route
  through the canaried media/generate paths above; subagent model overrides are
  session selections re-resolved (and canaried) by the runner.
- Production disable: `CCCODE_FREE_ONLY=0` (or legacy `OPENCODE_FREE_ONLY=0`) is
  ignored on every non-local/dev channel and when `NODE_ENV != test`, with a
  warning log; the canary cannot be switched off in release builds. Dev/test
  bypass is exercised by baseline fixtures only.

## 7. Checkpoint and recovery verification

Covered by the Stage 3 suites on Linux (§5) plus this pass's location snapshot
fix: checkpoints survive restart (close/reopen + two-process writes), journal
states are duplicate-safe and terminal-sticky, secrets never persist (canary
strings in inputs/results/errors), uncertain unsafe/unknown operations block
recovery until inspection/approval (approval never upgrades to blind replay),
compaction snapshots + injections preserve unresolved state, and concurrent
connections/processes write without corruption (WAL + `BEGIN IMMEDIATE` +
busy-timeout; integrity/FK checks green).

## 8. Security review findings

Fixed in this pass:

- **F1 (canary bypass):** `Generate.text` direct resolver path — see §3.2/§6.
- **F2 (migration race):** check-then-rename overwrite window — see §3.3.

Reviewed, no defect found (evidence in suites):

- Env precedence: `CCCODE_*` before `OPENCODE_*`; empty-string values fail
  closed for free-only; production ignores disable attempts (§6).
- Legacy config handling: legacy files read, CCcode files written; legacy
  sibling derivation requires the `cccode` basename, custom dirs skipped.
- Path traversal: checkpoint snapshot names are SQL parameters, never path
  components (no handoff files); migration entry names come from `readdir`
  (no separators), symlinks skipped, `auth.json` never copied; checkpoint DB
  path override is operator-controlled env only.
- DB permissions/corruption: checkpoint DB is owner-only (0600) on POSIX,
  WAL + integrity check on open, corrupt/newer DBs refused loudly, core DB
  untouched by checkpoint writes.
- Journal integrity: parameterized SQL throughout; execution IDs are
  runtime-issued call IDs; tools cannot address another session's state
  (session taken from invocation context only); read tools are catalog-gated
  by `checkpoint.read`, mutations assert `checkpoint.*`.
- Secret leakage: journal persists redacted ≤2000-char summaries + hashes;
  policy audit KV stores refs/reason codes only; plugin logs carry session
  IDs/origins/paths, no payloads. Redaction remains best-effort by design.
- Untrusted content: checkpoint/resume injection carries the session's own
  model-produced task state as a user-role message (same trust level as the
  conversation); tool outputs are summarized, never injected verbatim.
  Provenance labeling of injected state remains Stage 6 work (§11).

Broader Stage 6 candidates (documented, not implemented): centralized
redactor/provenance layer, permission presets, audit DB, injection corpus.

## 9. Performance measurements

Micro-benchmarks on the Windows host (Bun 1.4.4; temp DB; script not committed):

| Operation | Result |
|---|---|
| Eligibility over a 2,000-model catalog | 0.26 ms per full pass |
| Ranking/plan build over 2,000 models | 6.6 ms (cached 15 min per session/kind thereafter) |
| Journal start+complete per tool call | 1.31 ms |
| Checkpoint save (changed, no snapshot) | 0.76 ms |
| Checkpoint store open (existing DB) | 7.1 ms |
| Resume plan with ~1,000 journal rows | 8.2 ms |

Journal growth measured ≈0.7 KiB/row (680 KiB after the 1,000-call bench).
All overheads are negligible against tool/provider latency; no optimization
was warranted. Known scaling note: per-session journal rows are retained
indefinitely and `planResume` scans the session's rows — a retention/pruning
policy is a Stage 6 candidate (§11), not a current reliability problem.

## 10. Remaining failures and limitations

- Container-environmental only (§4): core ripgrep/search, flock-as-root,
  supervisor timing, descendant-kill; CLI server-lifecycle (PID 1 semantics,
  baseline-identical); gui-plugins pinned-Electron (no display/runtime).
  On the Windows host the same areas pass except the long-documented
  symlink-`EPERM`/`mktemp`/watcher-segfault host limits.
- Hosted Linux CI has not run (push disabled). The workflow exists
  (`.github/workflows/cccode-check.yml`); its trigger now includes
  `cccode-stabilization`. Exact authorized-run commands are in §12.
- No compiled-binary smoke test was rebuilt this pass (Stage 1 binary stands;
  logic covered by suites). `rustfmt` remains unavailable, so no
  protocol/codegen surfaces were touched.

## 11. Known risks for Stage 4

1. **Tool-list snapshots** (location-layer and any downstream equivalents) must
   be updated deliberately when Stage 4 adds tools — found once already (§3.4).
2. **Direct resolver/`Generate` callers** are the recurring canary-bypass shape;
   any new model-calling feature must route through the session plan, the
   generate-service assert, or the media canary — never raw resolver loads.
3. **Checkpoint journal growth** is unbounded per session; Stage 4 team
   concurrency will multiply writers — retention policy belongs in Stage 6,
   but Stage 4 should not assume unbounded scans stay cheap.
4. **Provenance**: checkpoint injection is same-session content today; team
   messaging (Stage 4) must not promote teammate/tool content into checkpoint
   context without the Stage 6 provenance layer.
5. **Brand-string drift**: Linux caught stale expectations the Windows host
   masked (its core suite cannot complete). Keep full-suite Linux runs in the
   loop for every stage; cheapest is the container recipe in §12.

## 12. Rollback instructions and authorized CI commands

Rollback: `git switch cccode-stage-0` (pre-stabilization) or
`git switch --detach cccode-baseline-2.5.1` (pristine OpenCode 2.5.1).
Stabilization fixes are independent small commits; revert individually if
needed. Runtime rollback of checkpoints: delete `<state>/cccode/checkpoint.db`
(recreated empty; core sessions unaffected). Free-only can no longer be
disabled at runtime in production (§6) — by design.

Exact commands for an authorized hosted run (workflow `cccode-check` on
`cccode-stabilization`, or locally in any Linux shell with Bun 1.4.4 +
Node 24.16.0):

```sh
bun install --frozen-lockfile
bun run check                # lint + full typecheck (42 tasks)
bun run brand-check
bun run lint:changed HEAD^1  # CI form
cd packages/core && bun run script/test.ts
cd packages/server && bun run test
cd packages/cli && bun run test
cd packages/tui && bun run test
cd packages/desktop && bun run test
cd packages/gui-plugins && bun run test
cd packages/util && bun run test
cd packages/model-policy && bun run test
cd packages/brand && bun run test
bun turbo typecheck:tsc      # official-tsc pass (CI source of truth)
```

The hosted workflow additionally runs the typecheck job on Ubuntu and unit
tests on Ubuntu + Windows; enabling it requires push authorization, which was
not assumed here.

## 13. Explicit confirmation

**Stage 4 has not been started.** No team orchestration/messaging/task-board,
worktree-isolated members, background TUI features, memory journal,
verification pipeline, permission redesign, or release infrastructure was
implemented. Changes are confined to the four fixes in §3 plus this record and
the CI trigger line. All research repositories remain clean; nothing was
pushed, published, or released; no real user data was used; no paid API
requests were made.

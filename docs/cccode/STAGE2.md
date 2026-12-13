# CCcode — Stage 2 Record (Free-Model Intelligence, F-02–F-06 + F-17)

**Date:** 2026-12-13
**Branch:** `cccode-stage-0` (continued)
**Baseline tag:** `cccode-baseline-2.5.1` (preserved)
**Scope:** Stage 2 only. No Stage 3+ features (no checkpoint/team/verification work).

---

## 1. What was built

### Pure policy package — `@cccode/model-policy` (`packages/model-policy`)

Dependency-free, deterministic logic (unit-tested, 16 tests):

- **Eligibility** (`eligibility.ts`): a model is eligible only when catalog pricing is
  verifiably zero (non-empty cost array, every input/output/cache field zero) or an active
  zero-factor promotion covers today. Empty cost = `unknown_cost` (never inferred free from
  a name), positive pricing = `paid`, expired promotion falls back to regular pricing,
  disabled/deprecated excluded. Promotional expiry is parsed per model and re-evaluated on
  every plan build (catalog freshness is inherited from the existing models.dev cache).
- **Classification** (`classify.ts`): local, deterministic task classes (explore, plan,
  simple_change, implementation, debugging, refactor, testing, review, documentation,
  large_context, chat) with complexity 1–5, required context, and tool need, from supplied
  features only (kind, agent, tool count, token estimate, optional recent user text).
  No prompt/code is sent anywhere for classification.
- **Ranking** (`rank.ts`): eligible-only ranking by catalog capability fit (tools, context
  vs. requirement, output limit), observed health, latency EWMA, and promotion expiry —
  with per-candidate reasons and per-rejection reasons. **No benchmark scores are invented
  or compared**; incomparable provider claims are not treated as measurements.
- **Failure classification** (`failure.ts`): rate-limit/quota/auth/model-not-found/5xx/
  timeout/network → fallback-eligible with scope+cooldown; certificate, content-filter,
  invalid-request, overflow/payload/media, and network-unreachable → not eligible
  (existing same-model/compaction/media handling retained).
- **Health** (`health.ts`): successes/failures, consecutive-failure circuit breaker with
  escalating cooldowns (cap 15 min), half-open by cooldown expiry + success, paid
  detection as terminal. Unknown quota is never treated as unlimited — failures accumulate
  cooldowns regardless of advertised quota.

### Core service — `packages/core/src/model-policy.ts`

Effect service (Location node, deps: KV) owning plan cache, KV-backed health/audit
(`cccode:model-policy:health:*`, capped audit list — no new DB/migration in Stage 2),
env configuration, and the canary:

- Config (env, `CCCODE_*` first): `FREE_ONLY` (default **true**; `0/false/off/no` disables
  with passthrough), `MAX_FALLBACKS` (default 2, clamp 0–5), `MODEL_ALLOW`, `MODEL_DENY`
  (allowlist can never whitelist a paid/unknown model — eligibility is checked first).
  Config-file keys are deferred: the config schema is protocol-exposed and regeneration
  needs `rustfmt`, unavailable here; env is the Stage 2 surface.
- `plan()`: builds a bounded candidate list per session+kind — requested model first iff
  eligible, else best eligible free model, with the skip reason recorded/audited.
- `advance()`: records the failure health, then advances the plan only for classified
  provider/model failures. Exhaustion is audited.
- `noteSuccess()`: records success/latency, marks verified-at, clears the plan so the next
  turn re-plans from the requested model.
- `assertEligible()` (canary core): fail-closed verdict from catalog info, resolved cost,
  or the fresh verdict cache; paid-detected health blocks permanently; rejections audited.

### Runner integration (the cross-provider seam)

- **`SessionRunnerModel.resolve`** now: select → policy plan → `experimental.model.resolve`
  hook (same-provider rule preserved; a hook pick already in the plan may cross providers)
  → canary assert on the exact catalog entry (or resolved cost for hidden models) →
  `ModelResolver` (which already resolves any catalog ref with its own provider credential,
  giving genuine cross-provider candidates). No eligible candidate ⇒ new
  `FreeModelsUnavailableError` listing rejection reasons. Because every attempt
  (primary, compaction, title, generate, retries, subagents, background sessions) re-resolves
  through here, the canary runs before any request is built on every path.
- **`SessionRunnerRetry`** consults the policy after the existing retry decision and plugin
  hook: classified failures are recorded; advancement happens **only pre-output**
  (`outputStarted` threaded from `step.ts`), so a switch can never duplicate a tool call or
  mid-stream side effect. Post-output failures keep same-model retry/continuation exactly
  as baseline. Rate-limit/quota switches skip the old provider’s backoff (delay 0);
  others use a capped 2s. Plan size is bounded by `maxFallbacks`.
- **`llm.ts`**: on fallback, publishes a visible synthetic notice
  (“Switched to free model … Conversation history is preserved; no tool calls were
  repeated.”); on completion, records success + attempt latency. History/tools/system are
  re-prepared identically per attempt; only the model ref changes.
- **Media canary:** `ModelResolver.loadMedia` (image/video/decision/transcription/speech)
  refuses non-zero-priced or unknown-priced models in strict mode (no paid API request is
  ever made by tests or by this code path — construction is local, requests are blocked
  before they exist).

### UX

- CLI: `cccode models` unchanged by default; `--free` lists only eligible models;
  `--why provider/model` prints eligibility state/reason, promotion expiry, tools/context/
  output, cost summary, status, and the unknown-quota caveat.
- TUI model picker/detail: strict `isFreeModel` (all pricing fields zero or active
  promotion), detail price shows `Free`, `Free until <date>`, `$x/$y`, or `Price unknown`;
  existing grouping/layout preserved.
- Transcript: fallback synthetic notice (above). Health/cooldown detail is in logs/audit
  KV and `models --why` catalog facts; a server diagnostics API is future work (would need
  protocol/codegen).

## 2. Verification (this Windows host; Bun 1.4.4 / Node 24.16.0)

| Check | Result |
|---|---|
| `@cccode/model-policy` tests | **PASS** 16/16 (eligibility incl. `cost: []`, promotion expiry, classification, ranking filters/tie-break, failure taxonomy, health circuit breaker) |
| Core `model-policy.test.ts` | **PASS** 6/6 (config precedence, plan order/advance/reset, paid-skip, permanent-failure refusal, canary blocks, diagnostics health) |
| Core targeted (config/discovery/normalization/policy; webfetch/models/google UA) | **PASS** |
| `bun run check` | **PASS** (42 tasks incl. new package) |
| `typecheck:tsc` (model-policy/core/cli/tui) | **PASS** |
| `bun run lint:changed` | **PASS** 0 problems |
| `bun run brand-check` | **PASS** |
| `packages/server` full (canonical script) | **PASS** 279 pass, 9 skip, 0 fail |
| `packages/cli` full | 469 pass, 19 skip, **11 fail = Stage 0/1 host baseline** (`mktemp` missing ×1, upgrade fixture spawn timeouts ×10) |
| `packages/tui` full | 1811 pass, 15 skip, **9 fail = baseline** (all symlink `EPERM` fixture failures) |
| `packages/core` full suite | **Incomplete on this host** — Bun watcher segfault, identical to Stage 0 baseline; targeted suites above pass. Linux CI required. |
| Paid-request canary | Covered by unit/service tests with fake catalogs (paid/unknown blocked, zero outbound construction beyond local model building). **No real paid API request was sent.** |
| Compiled binary smoke | Not rebuilt for Stage 2 (Stage 1 binary verified); logic is covered by service/unit tests + full suites. |

Test-environment note: baseline fixtures use fake/local models with placeholder pricing, so
core/server test harnesses set `CCCODE_FREE_ONLY=0` (core `script/test.ts` + `test/preload.ts`,
tui/cli preloads). Production default remains strict; dedicated policy tests pass explicit
strict config via `layerWith`, so the canary is genuinely exercised.

## 3. Known limitations / unresolved

1. **Config-file keys deferred** (`free_only`/`model_policy` in `cccode.json`): schema is
   protocol-exposed and codegen needs `rustfmt` (absent). Env-only in Stage 2.
2. **Classification text signals** are implemented and unit-tested, but the runner currently
   passes agent/kind/tool/token features only (history is loaded after model resolution);
   text-driven classes therefore apply when callers supply text. Agent/size-driven classes
   are live.
3. **No benchmark data** by design: ranking uses catalog capabilities + locally observed
   health/latency only. Provider free-tier *terms* (regional/usage restrictions not in the
   catalog) cannot be verified from catalog data; unknown quota accrues cooldowns on failure
   and is surfaced in `--why` output.
4. **Fallback safety boundary:** switching is allowed only pre-output. Failures after output
   started (including interruptions mid-tool) keep baseline same-model retry/continuation —
   by design, to avoid duplicate side effects. Context-overflow still goes through
   compaction rather than switching (existing recovery), documented in code.
5. **Health persistence** is KV in the core DB (Stage 2 simplification vs. the planned
   separate `policy.db`); read-modify-write is last-write-wins under concurrent sessions.
6. **Hosted Linux CI not run** (push still disabled) — full core suite + cross-OS regression
   remain the merge gate, as in Stages 0–1.
7. Media/decision canary covers resolver paths; exotic direct `ai.stream` callers outside
   sessions (none known in-tree beyond the covered session paths) are out of scope.

## 4. Rollback

Tag `cccode-baseline-2.5.1` preserved; Stage 2 commits sit on `cccode-stage-0` above the
Stage 0/1 commits. Reverting the Stage 2 commit range (or checking out the Stage 1 head
`323d6f96fd`) restores the Stage 1 tree. (Stage 3 hardening superseded the original
`CCCODE_FREE_ONLY=0` runtime-rollback note: production builds now ignore that variable;
the bypass exists only on local/dev channels and in test runs.) All research repositories
remain clean/unmodified; no push/publish/release;
no real user data touched (tests use temp fixtures; canary tests use fake catalogs only).

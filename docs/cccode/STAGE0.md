# CCcode — Stage 0 Record (Freeze and Governance)

**Date:** 2026-12-13
**Baseline:** OpenCode 2.5.1, commit `1bd6c99484c787138ee5055d111d6cd1f4b83e9e` (branch `dev` in research)
**Development branch:** `cccode-stage-0` (this clone only)
**Rollback tag:** `cccode-baseline-2.5.1` → baseline commit above
**Scope:** governance only. No application source under `packages/` was modified; Stage 1 has not begun.

---

## 1. Repository verification (before any change)

All nine research repositories were verified clean at their recorded heads:

| Repository | Branch | HEAD | Status at Stage 0 start |
|---|---|---|---|
| opencode | dev | `1bd6c99484c787138ee5055d111d6cd1f4b83e9e` | clean |
| checkpoint-orchestrator | main | `26becb2c8237001ddb341347d0582b9e318e1d4d` | clean |
| opencode-ensemble | main | `f52c2afa305777b43026b1cdbc04502defa1a7fd` | clean |
| opencode-resume-checkpoint | main | `83245f419f77bc26bdaef991f54b71a13fc58471` | clean |
| opencode-model-router | main | `38679b61f0752c1f5d04afb2cc192929bbb9aec0` | clean |
| oh-my-openagent | dev | `1ec5efbae71ee291ce3cbf7e7505c092787a3805` | clean |
| Zoo-Code | main | `18e05e1337c7aa9e08604f5694e465c5d8b61fa7` | clean |
| opencode-background-tasks | main | `122738a987e9159e9eb2f8aece5d2dd884616c1d` | clean |
| opencode-agent-memory | main | `fa796e046f4f908434963083a1f62cd5f0f9d9ef` | clean |

Toolchain verified: Bun 1.4.4, Node v24.16.0, Git 2.52.0.windows.1.

## 2. Clone, branch, rollback point

- Cloned **locally** with `git clone --no-hardlinks --branch dev research\opencode CCcode` into the previously empty `CCcode/` directory. The research repositories were only read; all nine remained clean afterwards (re-verified at the end of Stage 0).
- Remotes in the clone: `upstream` → `https://github.com/anomalyco/opencode.git`; `research` → local `research/opencode` path. Both push URLs were set to `no-push://disabled-stage0` so nothing can be pushed by accident in Stage 0. Nothing was fetched from the network remote, pushed, published, or released.
- Created annotated tag `cccode-baseline-2.5.1` at the baseline commit **before** any edit, then branch `cccode-stage-0` from it. The clone HEAD started exactly at `1bd6c99…`.
- Rollback: `git switch --detach cccode-baseline-2.5.1` returns to the pristine baseline inside the clone; deleting the clone and re-cloning `research/opencode` also fully recovers (research copy untouched). To drop the Stage 0 commit: `git switch cccode-stage-0 && git reset --hard cccode-baseline-2.5.1` (clone-local only; not performed).

## 3. License decisions (Stage 0 gate)

Machine-readable register: `licenses.json`. Human register: `THIRD_PARTY_NOTICES.md`.

| Component | Decision |
|---|---|
| OpenCode (MIT, Copyright (c) 2025 opencode) | **Included as engine.** Full MIT text remains in `LICENSE`. Rebrand must not use upstream marks as CCcode identity. |
| checkpoint-orchestrator (MIT, Evan) | Approved for Stage 3 vendor + port with notice. Not copied in Stage 0. |
| opencode-ensemble (MIT, contributors) | Approved for Stage 4 **V2-only** port with notice. Not copied in Stage 0. |
| opencode-background-tasks (MIT, PrismKitty) | Approved for Stage 5 built-in TUI port with notice. Not copied in Stage 0. |
| opencode-resume-checkpoint (MIT, engida32) | Ideas only; small functions only with attribution after review. Not copied in Stage 0. |
| opencode-agent-memory | **BLOCKED for copying — see §3.1.** No code, text, or tests copied in Stage 0. |
| opencode-model-router (no license) | **Blocked permanently unless upstream licenses it.** Clean-room ideas only; paid tiers disqualifying regardless. |
| oh-my-openagent (SUL-1.0) | **Blocked.** Do not copy code/text/tests/config. |
| Zoo-Code (Apache-2.0) | Rejected on architecture; not included. Any future reuse needs a separate Apache compliance review. |

### 3.1 agent-memory provenance — evidence and resolution

Evidence inspected in `research/opencode-agent-memory`:

- `LICENSE` (only ever touched in the initial commit `6643c58`, Josh Thomas, 2025-12-19): `Copyright (c) 2025 Josh Thomas`, MIT.
- `package.json`: author `Angelo Pantano <ghilteras@protonmail.com>`, `"license": "MIT"`, repository `Ghilteras/opencode-agent-memory`.
- `README.md`: “Originally created by Joshua David Thomas… Maintained by Angelo Pantano.”
- Git authorship (`git shortlog -sn HEAD`): **Ottavio (opencode) — 50 commits** (including HEAD `fa796e0` and the 2.6.0 feature commits), Josh Thomas — 8, Angelo Pantano — 1 (a docs commit, `009f832`), dependabot — 1. No `NOTICE` file and no per-file copyright headers attribute the Ottavio/Angelo contributions.

**Resolution:** the repository asserts MIT, but the grants for the dominant post-fork work (Ottavio) and the named maintainer (Angelo) are not documented beyond the original LICENSE file naming only Josh Thomas. That is unresolved provenance for copying purposes.

- **No agent-memory code, text, prompts, or tests will be copied** until written confirmation is obtained from the maintainer/original author and recorded here. This blocks copying, not thinking: F-19 remains spec-only and may later be implemented clean-room from the functional specification in the planning documents (which copies nothing), or unblocked by confirmation.
- Independent of provenance, CCcode also rejects wholesale adoption: no embedding warmup/sidecars (`@huggingface/transformers`, `onnxruntime-node`), no reranking transport (external, potentially billable excerpt sends), no `Bun.spawn` freshness check, no global-by-default raw journal, no system-prompt injection of journal content. Upstream’s embedding-compatibility rule (`AGENTS.md`) therefore does not bind CCcode; any future legacy-journal import reads `.md` entries only and ignores `.embedding` sidecars.

### 3.2 Still open (not Stage 0 blockers, release gates)

- CCcode’s own license (proprietary vs open source) — decide before first public release; MIT notices travel either way.
- SBOM/license gate over transitive dependencies (baseline lockfile) before release; Stage 0 ran no SBOM generator.
- Trademark search for “CCcode” and confirmation of OpenCode mark status in target markets before branding launch.
- Free-provider terms review before enabling any provider by default.
- Clean-room record for the free-model policy (Stage 2) — spec-first rule already adopted: no model-router code/text may be consulted during implementation.

## 4. CI established

New workflow: `.github/workflows/cccode-check.yml` (governance config; not application source).

- Triggers: push to `cccode-stage-0`, PRs to `cccode-stage-0`/`dev`, manual dispatch.
- `check` job (Ubuntu): repo `setup-bun` action (Node 24 + Bun from `packageManager`, frozen install), `bun run lint`, `bun run typecheck:tsc` (official compiler is the CI source of truth).
- `unit` job (Ubuntu + Windows): same setup, git identity, then
  `bun turbo test --filter=@opencode/core --filter=@opencode/server --filter=@opencode/cli --filter=@opencode/tui --concurrency=3`
  with `OPENCODE_EXPERIMENTAL_DISABLE_FILEWATCHER=true` on Windows (mirroring upstream `check-test.yml`).

**Hosted CI was not executed in Stage 0** because pushing is prohibited in this stage (push URLs disabled). The CI *results* below are the identical commands run locally on this Windows host (Bun 1.4.4, Node 24.16.0).

## 5. Baseline regression results (local equivalents, unmodified baseline)

Dependencies: `bun install --frozen-lockfile` in the clone only — 1550 packages installed; lockfile unchanged (`git status` clean afterwards). Bun reported some lifecycle scripts blocked (`bun pm untrusted` lists e.g. `@ast-grep/cli`, `@parcel/watcher`, `sharp`, `workerd`); checks/tests below ran regardless. No dependency was added by CCcode.

| Command (working dir) | Result |
|---|---|
| `bun run check` (root) | **PASS.** Lint completed (anti-slop *warnings* only, as in baseline; one ast-grep unused-suppression notice in `packages/util`) and typecheck succeeded for 40/40 packages. |
| `bun run test` (`packages/server`, harness = core `script/test.ts`) | **PASS.** 279 pass, 9 skip, 0 fail across both shards (177 + 111 tests). Early `ERROR` log lines are expected defect-response fixtures exercised by passing tests. |
| `bun run test` (`packages/cli`) | **FAIL (host environment).** 465 pass, 19 skip, 11 fail of 495 tests / 63 files: 1× `Bun.$ mktemp` → `bun: command not found: mktemp` (Windows), 10× upgrade-command timeouts at 30s (version-lookup/network path on this host). |
| `bun run test` (`packages/tui`) | **FAIL (host environment).** 1811 pass, 15 skip, 9 fail of 1835 tests / 235 files. All 9 failures are symlink `EPERM` in plugin-fixture tests (host lacks symlink privilege/developer mode); no assertion failures in product logic were observed. |
| `bun run test` (`packages/core`) | **INCOMPLETE (host/Bun).** Both shards crashed with a Bun segmentation fault in the native watcher (`watcher.node…KERNEL32.dll`) before final tallies — the Windows watcher flakiness upstream’s own CI comments on. 16 environment failures were logged before the crashes: symlink `EPERM` (artifact/filesystem/composer/icon tests) and `ChildProcess.spawn` failures executing `pwsh.exe` from WindowsApps (automation-shell + machine-path tests). No CCcode code exists yet, so these are baseline-on-this-host results, not regressions. |

Interpretation: the unmodified baseline typechecks/lints clean and its server suite passes outright here; core/cli/tui failures are attributable to this Windows host (no symlink privilege, `mktemp` absent, WindowsApps `pwsh` spawn, upgrade-network timeouts, Bun watcher segfault). **Before Stage 1 merges land, the full core suite must pass in hosted Linux CI** (already wired in `cccode-check.yml`); locally, enabling Windows Developer Mode/symlink privilege is the prerequisite for a clean full run.

Not run in Stage 0 (remain for CI/first-push): packaged binary build (`packages/cli build`), macOS/Linux smoke tests, startup/latency/DB-size captures.

## 6. Files changed in Stage 0 (clone only; no application source)

| File | Purpose |
|---|---|
| `upstream.json` | Pins baseline commit/remote, rollback tag, branch, sync policy |
| `licenses.json` | Machine-readable component/license register with dispositions |
| `THIRD_PARTY_NOTICES.md` | Human-readable notices + Stage 0 inclusion status |
| `.github/workflows/cccode-check.yml` | CCcode CI (check + baseline unit matrix) |
| `docs/cccode/STAGE0.md` | This record |

`node_modules/` was created by the frozen install and is gitignored. `bun.lock` is unchanged. No file under `packages/` (source, tests, or config) was modified, added, or deleted.

## 7. Remaining blockers after Stage 0

1. **agent-memory copying blocked** pending written MIT provenance confirmation from maintainer/original author (or proceed clean-room for F-19). No code copied meanwhile.
2. **Full core regression on Linux CI** required before Stage 1 work merges (Windows host cannot complete it cleanly; see §5).
3. **Hosted CI run** requires an approved push to a CCcode remote (currently disabled by design).
4. **CCcode own license + trademark/provider-terms review** — pre-release gates, not Stage 0 blockers.
5. `opencode-model-router` (no license) and `oh-my-openagent` (SUL-1.0) remain permanently blocked for copying.

## 8. Recoverability confirmation

- `research/opencode` still at `1bd6c99484c787138ee5055d111d6cd1f4b83e9e` on `dev`, clean — re-verified after all Stage 0 work.
- Clone tag `cccode-baseline-2.5.1` points at the same commit; branch `cccode-stage-0` started there. Original OpenCode user data/config paths were never read for writing, migrated, or modified.
- Nothing was pushed, published, released, deleted, or rewritten (no history rewrite anywhere).

# CCcode — Final Production Readiness

**Date:** 2026-12-13
**Branch:** `final-readiness` (from approved Stage 7 HEAD `81e584c55a`)
**Baseline tag:** `cccode-baseline-2.5.1` (preserved)
**Scope:** implementation, distribution, testing, and release validation.
Nothing was published, pushed, signed with production credentials, or
uploaded to any public registry. Public-publish readiness was validated
with identical tarballs served from a loopback-only registry.

---

## 1. Verdict

**READY WITH EXPLICIT PLATFORM LIMITATIONS**

The product is fully validated on the supported platforms below
(Windows x64, Linux x64/glibc). Unsupported platforms are excluded from
the initial release rather than advertised unverified. Before public
announcement, the operator must complete the external release actions in
§12 (npm publish under the `cccode` name, production signing key +
hosted update feed, legal-review sign-off). No code changes are required
for those steps.

Installation, launch, the full CLI, live coding workflows, database
persistence, and security checks pass on both supported platforms.

## 2. Final architecture

OpenCode 2.5.1 remains the engine. CCcode adds, at the product boundary
and in dedicated packages:

- **Distribution:** unscoped npm package `cccode` (launcher + postinstall)
  with unscoped platform packages `cccode-<target>` as optional
  dependencies. The postinstall stages the platform binary next to the
  target, verifies it runs (`--version`), and only then swaps it in.
- **Model policy** (`@cccode/model-policy`): production free-only
  eligibility (catalog zero-cost or active zero-factor promotion),
  ranking/health, and the paid-request canary at the central resolver.
- **Checkpoints** (`checkpoint.db`): durable task journal, side-effect
  classification, safe recovery (no blind replay of unsafe operations).
- **Teams** (`@cccode/team`, `team.db`): lifecycle, dependency-gated task
  graph, provenance-framed messaging, worktree isolation, gated merge.
- **Verification** (`@cccode/verify`, `verify.db`): requirement/evidence
  core with code-state fingerprinting and completion gates.
- **Audit** (`@cccode/audit`, `audit.db`): hash-chained local audit log,
  permission presets intersected with parent scope, secret redaction,
  retention purge that never deletes audit records.
- **Databases:** all stores take consistent `VACUUM INTO` backups before
  migrations; newer schemas are refused, never deleted or downgraded.
- **Updater:** fail-closed without a configured CCcode feed; metadata
  allowlist + downgrade refusal; installer SHA-256 sidecar required;
  optional Ed25519 signature verification (`CCCODE_UPDATE_PUBLIC_KEY`).
- **Identity:** `cccode` binary/config/state paths via `@cccode/brand`;
  legacy `opencode`/`opencode2` commands and `OPENCODE_*` env/config
  spellings remain working compatibility aliases.

## 3. Supported platforms

| Platform | Package | Validation |
|---|---|---|
| Windows x64 | `cccode-windows-x64` | **Supported.** Built on Windows, installed via npm in a clean prefix/HOME (Bun not required), full CLI inventory, live coding tasks, uninstall/reinstall. |
| Linux x64 (glibc) | `cccode-linux-x64` | **Supported.** Built natively in a clean Linux container, installed via npm in `node:24-bookworm-slim` (no Bun), launch/CLI/server/DB persistence, uninstall/reinstall. |
| macOS ARM64/x64, Linux ARM64, musl, no-AVX2 baseline, Windows ARM64 | — | **Excluded from initial release.** Not published; do not advertise until runtime-tested on target hardware/CI. |

Builds must run on the target OS: a Linux binary cross-compiled from a
Windows host embeds Windows absolute paths and its server fails at
runtime (found and fixed during this stage; CI builds Linux on Ubuntu).

## 4. Installation (verified)

```bash
npm install -g cccode
cccode --version   # cccode v2.5.1
cccode --help
cccode
```

Verified exactly in this environment against a loopback Verdaccio
registry serving the identical tarballs that would be published
(`npm install -g cccode --registry http://127.0.0.1:4873`):

- Windows: fresh prefix + isolated HOME + fresh npm cache; postinstall
  replaced the placeholder with the real 278,578,176-byte binary;
  `cccode`, `cccode2`, `opencode`, `opencode2` shims all created;
  uninstall removed the command; reinstall restored it.
- Linux (Docker, no Bun): same flow; session/DB/audit commands pass;
  uninstall (`removed 2 packages`) and reinstall pass.

The package name `cccode` was unpublished on the public registry at
validation time (404), as were `cccode-windows-x64` /
`cccode-linux-x64`. Public visibility begins only when the operator
publishes (§12) — this stage deliberately did not publish.

Newer npm versions may warn `install-scripts` blocked; documented remedy:
`npm install -g --allow-scripts=cccode cccode` (see `INSTALLATION.md`).

## 5. npm package architecture

- `cccode@2.5.1` — contains `bin/cccode.exe` placeholder,
  `postinstall.mjs`, `package.json` (bin: cccode + legacy aliases;
  `os: [linux, win32]`, `cpu: [x64]`; optionalDependencies on both
  platform packages), `LICENSE`, `THIRD_PARTY_NOTICES.md`, `README.md`.
- `cccode-windows-x64@2.5.1` / `cccode-linux-x64@2.5.1` — contain
  `bin/cccode[.exe]`, `package.json` (name/os/cpu), `LICENSE`.
- Postinstall: detects OS/arch/glibc-musl/AVX2, stages candidates,
  version-verifies the staged binary, then renames it into place;
  unsupported platform/CPU errors are explicit. No unverified downloads:
  binaries arrive only as npm optional dependencies (registry integrity
  checks apply), never via install-time fetch of executables.
- Tarball SHA-256 (final rebuild in §11), sizes, and provenance are
  recorded in `SHA256SUMS.txt`/`provenance.json` by
  `script/release-artifacts.ts`; signing is fail-closed
  (`RELEASE_SIGN=1` without a key exits 1 — re-verified this stage).

## 6. Complete CLI command reference (verified inventory)

Root: `cccode [<directory>] [--continue/-c] [--session/-s] [--prompt/-p]
[--standalone] [--server] [--auto]`; `--help/-h`, `--version/-v`;
invalid flags exit 1.

| Command | Subcommands | Verified |
|---|---|---|
| `upgrade` (alias `update`) | `[target] [--method/-m]` | help ✓; no-feed refusal ✓ |
| `uninstall` | `--dry-run`, `--force/-f` | help + dry-run ✓ |
| `migrate` | — | help ✓; populated E2E ✓ (copy-only, auth skipped, idempotent) |
| `audit` | `list`, `show`, `verify`, `purge` | help ✓; verify/list/purge dry-run on empty log ✓ |
| `db` | `backup`, `check` | help ✓; check/backup all 5 stores ✓ |
| `team` | `list`, `status` | help ✓; empty/missing states ✓ |
| `acp` | `--login` | help ✓ |
| `api` | operation/method+path, `-d`, `-H` | help ✓ |
| `debug` | `agents`, `config`, `heap-dump`, `paths` | help ✓; `debug paths` ✓ |
| `auth` | `list`, `login`, `logout`, `export`, `import`, `switch` | help ✓; `auth list` empty ✓ (env-key auth exercised live, §8) |
| `login` | (hidden alias of `auth login`) | help ✓ |
| `mcp` | `list`, `add`, `auth`, `logout` | help ✓ |
| `plugin` | `list`, `add`, `check`, `update`, `remove` | help ✓ |
| `models` | `--free`, `--why provider/model` | help ✓; free list + why (free & paid) ✓ |
| `stats` | `--days/--year/--all/...` | help ✓; `--days 0` ✓ |
| `mini` | TUI-minimal flags | help ✓ |
| `run` | message, `-c/-s/-w`, `-m`, `--agent`, `--format`, `-f`, `--auto` | help ✓; live runs §8; no-provider refusal ✓ |
| `session` | `list`, `delete`, `export`, `import` | help ✓; `session list` ✓ (Win+Linux) |
| `service` | `start`, `restart`, `status`, `stop`, `get`, `set`, `unset` | help ✓; set port/status/stop ✓ |
| `reload` | — | help ✓ |
| `machine` | `add`, `list`, `remove`, `update` | help ✓ |
| `pair` | `--url`, `--remote`, `--yes/-y` | help ✓ |
| `serve` | `--hostname`, `--port`, `--cors`, `--service`, `--stdio` | help ✓; live server HTTP 200 smoke ✓ |

There is no top-level `config` command in the real CLI (configuration
inspection is `debug config`); no commands were invented or removed.
Interactive TUI/mini terminal driving is covered by the TUI test suites
(§10) and `serve` web-UI smoke; a manual TTY session was not driven in
this environment (recorded as Partially verified in §13).

## 7. Build and release instructions

```sh
bun install --frozen-lockfile
bun run check
# per-target builds (always set version/channel; build Linux on Linux):
OPENCODE_VERSION=2.5.1 OPENCODE_CHANNEL=latest OPENCODE_TARGET=windows-x64 \
  bun run --cwd packages/cli script/build.ts --single --outdir=dist-win
OPENCODE_VERSION=2.5.1 OPENCODE_CHANNEL=latest OPENCODE_TARGET=linux-x64 \
  bun run --cwd packages/cli script/build.ts --single --outdir=dist-linux
# merge cli-windows-x64/ and cli-linux-x64/ into packages/cli/dist/, then:
bun run --cwd packages/cli pack
bun script/release-artifacts.ts --dist dist/npm --version 2.5.1 --channel stable
```

CI: `.github/workflows/cccode-check.yml` (push/PR: lint + tsc typecheck,
unit tests for core/server/cli/tui + `@cccode/*`, installer syntax) and
manual-only `.github/workflows/cccode-release.yml` (per-target builds,
checksums/provenance, npm-pack staging job; **no publish step**; pinned
actions; `contents: read`). Hosted runs require push authorization
(external, §12).

## 8. Actual coding-task results (live provider)

Environment: installed Windows binary, isolated HOME, credentials via
process env (`OPENROUTER_API_KEY`, `OPENCODE_API_KEY` from an
operator-supplied file outside the repo; values never printed).
Model for all tasks: `openrouter/meta/muse-ember-1.1:free` — verified
zero-cost at request time via `cccode models --why`
(`declared_free`, catalog pricing zero). Zen free models
(`opencode/big-pickle`, `opencode/deepseek-v4.1-flash-free`) returned
free-quota exhaustion for this key and `opencode-go/*` requires a Go
subscription; neither was used. No paid request was made; a paid model
(`openrouter/anthropic/claude-sonnet-4.5`) is correctly reported
`paid — ineligible (catalog pricing is positive)`.

| Project | Task | Agent result | Independent verification |
|---|---|---|---|
| A bugfix | Fix 4 planted bugs (subtract/multiply/divide/average) | exit 0, 29s, correct per-bug explanation | `node --test` 5/5 pass; tests unchanged (diff = calc.js only) |
| B feature | Priority support (validate/filter/stable sort) + tests + CLI | exit 0, 45s | `node --test` 8/8; external script verified sort stability, invalid-priority throw, filter, store-order preservation, completion keeps priority |
| C refactor | Deduplicate pricing logic into one helper | exit 0, 44s | `node --test` 9/9; discount formula occurs exactly once; exports unchanged |
| D debugging | 3 interacting bugs with misleading errors | exit 0, 73s | `node --test` 4/4; root-cause explanation (parser truncation, shared-array store, wrong-field sum, masked failure) matches diffs |
| E unfamiliar repo | Python: `--min-length` CLI + `longest_words()` | exit 0, 43s | `python -m unittest` 11/11; external script verified CLI filtering, longest-word ordering/ties/distinctness |
| F larger | Code fences + HTML escaping + index page | exit 0, 127s | `node --test` 6/6; external CLI build verified escaping (no injection), code-block handling, title-sorted index |

Final code was checked independently in every case (fresh test runs and
external verification scripts), not taken from the agent's explanation.

## 9. Integrated systems results

- **Free-only policy:** `models --free` lists 31 eligible models;
  `--why` distinguishes declared-free vs paid vs unknown; live runs used
  only a verified-free OpenRouter model; production canary + fallback
  paths are covered by the Stage 2/6 suites in §10. No paid request made.
- **Checkpoints:** `db check/backup` create and back up `checkpoint.db`
  (schema v3) on Linux; recovery/safety logic covered by core suites.
- **Teams:** `team list/status` empty states verified on the binary;
  lifecycle/messaging/worktree/merge logic covered by `@cccode/team` +
  core suites. A live multi-agent bash session was not driven (Partially).
- **Verification:** gate logic covered by `@cccode/verify` suites;
  live `run` completions in §8 produced test-backed results.
- **Audit/security:** hash-chain verify on empty log ✓; permission
  presets, redaction, provenance, prompt-injection framing, and purge
  safety covered by `@cccode/audit` + core suites (§10). Untrusted
  content paths (SSH/WSL bootstrap, install script, updater) no longer
  fetch upstream OpenCode artifacts (fixed this stage, §11/§13).
- **Database migration:** pre-migration backups + newer-schema refusal
  covered by suites; `db backup` produced versioned backups of all five
  stores on Linux ✓. Legacy OpenCode migration E2E ✓ (§6).

## 10. Automated test results

- `bun run check` (lint + typecheck, 45 tasks): **pass** (after fixing
  the gzip-options type error found in this stage's pack code).
- CI unit suites (turbo, Windows host): `@cccode/model-policy` 16✓,
  `@cccode/team` 22✓, `@cccode/verify` 12✓, `@cccode/audit` 11✓,
  `@cccode/brand` 8✓; `@opencode/tui` 1815✓ / 10 fail;
  `@opencode/core` 4091✓ / 28 fail (first phase; second phase
  3751✓ / 70 fail); `@opencode/server` 271✓ / 8 fail across its two
  phases; `@opencode/cli` 467–471✓ / 17–21 fail across runs (507 tests,
  run-dependent). Root causes on this host, none in code changed by this
  stage (core/server/tui untouched; cli changes are updater + brand
  strings with dedicated passing tests):
  - Windows symlink fixtures fail `EPERM` (host lacks symlink privilege;
    TUI suite was green on Linux in Stage 7).
  - 30s timeouts only under 3-suite parallel load (cold transpile-cache
    CLI subprocesses, git fixture spawns): the same tests pass solo in
    4–7s on both Stage 7 HEAD and this HEAD (verified for auth, service
    port, upgrade, and VCS samples; mini-config `mktemp` failure is
    identical at baseline).
  - Core shell tests spawn `pwsh` via the WindowsApps alias, which
    fails to spawn under load; server OAuth tests find ports
    1455/1457 already busy on this machine.
  Hosted CI on GitHub runners (ubuntu+windows) remains the authoritative
  environment and is an external action (§12).
- **Hosted CI (after push to github.com/aabo5/CCcode):** `cccode-check`
  run 49152005415 at `40459b59b0` — **all jobs pass**: lint + official-tsc
  typecheck ✓, unit (ubuntu-latest) ✓, unit (windows-latest) ✓,
  packaging syntax ✓. Earlier hosted runs exposed and drove fixes for
  D-020…D-022 below; the Windows-host discrepancies above did not occur
  on the GitHub runners once those fixes landed.
- Targeted suites run during defect fixing: `update-verify`,
  `upgrade`, `updater-install` (58 pass / 4 skip after fixes),
  gui-plugins ssh/wsl bootstrap, desktop electron config tests.
- Before the push, the same commands were run locally on Windows
  (+ Linux container runtime smoke); after the push, hosted CI above is
  the authoritative result.

## 11. Cross-platform, performance, and final artifacts

- Windows x64: built on the Windows host (Bun 1.4.4, Node 24.16.0);
  clean npm install/launch/CLI/live coding/uninstall/reinstall ✓.
- Linux x64: built natively in `node:24-bookworm-slim` from a clean
  `git archive`; clean npm install/launch/server/DB/uninstall/reinstall ✓.
  (The earlier Windows-cross-compiled Linux binary failed server-backed
  commands due to embedded Windows paths — defect D-015 class, fixed by
  building on Linux; CI already builds Linux on Ubuntu.)
- macOS/ARM/musl/baseline: **not verified, not published** (§3).
- Performance (this host, 12 GB RAM, Intel x64): `--version` ≈0.4s idle
  (≈2–3s while test suites ran concurrently — load noted, no target
  claimed); `--help` similar; binary sizes: Windows 278,578,176 B,
  Linux 276,560,048 B (native build); tarballs ≈134–136 MB compressed;
  `db backup` of fresh stores sub-second. Single-run samples only —
  no stability claim beyond these observations.
- Final tarball SHA-256 hashes (rebuilt from this branch's HEAD,
  including brand-string fixes; Linux binary unchanged from the native
  Docker build):
  - `cccode-2.5.1.tgz` — `dfad45622a6ad505470c9c7e9eedb668fe90cf24c9945606a8727539bd9d45eb` (6,602 B)
  - `cccode-linux-x64-2.5.1.tgz` — `92b03c6f44304da7c6b08d1cca0fa2b397837c46756cdd7e9630de6898f93e57` (134,535,343 B)
  - `cccode-windows-x64-2.5.1.tgz` — `18a46de406cafc73b42574003bcda0bcc37aa82ae5a5faee6d1bafc70ba3b5f6` (136,050,143 B)
  - Standalone `cccode-linux-x64.tar.gz` archive also produced
    deterministically (entry mode 0755, uid/gid 0, mtime 0).
  After the final rebuild, both platform installs were re-verified from
  the loopback registry (Windows: install + `Uninstall CCcode` banner;
  Linux: full smoke incl. session list, DB backup, uninstall/reinstall).

## 12. External requirements (operator actions before public announcement)

These are gated by §16 of the mission and were **not** performed:

1. **Publish npm packages** with an account owning the names:
   `cccode@2.5.1`, `cccode-windows-x64@2.5.1`, `cccode-linux-x64@2.5.1`
   (names verified unpublished on 2026-12-13). Publish platform packages
   first, then `cccode`. Until then, `npm install -g cccode` from the
   public registry cannot work; the identical tarballs were verified via
   a loopback registry.
2. **Production signing:** generate an Ed25519/minisign key pair, store
   the secret in CI secrets (`RELEASE_SIGNING_KEY`), publish the public
   key, and re-run the manual release workflow with signing enabled.
   Desktop Authenticode/notarization likewise needs maintainer
   certificates (desktop is excluded from the initial release).
3. **Hosted update feed:** deploy a CCcode feed
   (`CCCODE_UPDATE_URL`) serving `/update/api/...`, `/v2/install`,
   `install.sha256` (+ `.sig` and `metadata.signature` +
   `CCCODE_UPDATE_PUBLIC_KEY` distribution if signature enforcement is
   enabled). The updater is fail-closed until then.
4. **Legal review sign-off:** MPL-2.0 native components and CC-BY-SA
   test-data handling in `docs/cccode/DEPENDENCY_LICENSES.md`, plus the
   assembled MIT grant wording. Engineering inventory/notices are
   complete; the legal confirmation is external.
5. ~~Push branch + hosted CI confirmation~~ — **done:** `final-readiness`
   is pushed to github.com/aabo5/CCcode (default branch) and hosted
   `cccode-check` is green (`40459b59b0`, run 49152005415). A manual
   staging run of `cccode-release.yml` remains optional operator work
   before publishing. Excluded research repositories
   (opencode-model-router, oh-my-openagent, Zoo-Code, agent-memory)
   remain out of all artifacts regardless.

## 13. Defect ledger

| ID | Severity | Defect | Disposition |
|---|---|---|---|
| D-001 | low (test env) | `upgrade` tests time out under bare `bun test` concurrency (cold-cache CLI subprocesses); pass with the package's own flags (`--parallel=2 --no-isolate`) | Documented; no code change |
| D-002 | critical | npm distribution used upstream-owned `@opencode/cli*` names; `npm install -g cccode` impossible | **Fixed:** unscoped `cccode` + `cccode-<target>` build/pack/launchers/postinstall |
| D-003 | critical | Root `install` script `--version` path resolved upstream `@opencode`/`@opencode-ai` packages | **Fixed:** resolves only `cccode-<target>`; feed naming anything else refused |
| D-004 | high | SSH remote bootstrap fetched upstream `@opencode/cli-<target>` tarballs and used `opencode` binary/cache paths | **Fixed:** `cccode-<target>` archives, `cccode` binary/paths (legacy discovery fallback kept) |
| D-005 | high | WSL bootstrap and SSH installer branch curled the upstream OpenCode installer | **Fixed:** WSL uses CCcode npm archive/local binary; SSH installer branch fails closed |
| D-006 | high | Updater did not recognize the published `cccode` package (install-method detection) | **Fixed:** regex + regression test |
| D-007 | medium | Release-metadata allowlist rejected `cccode`; checksum-only trust | **Fixed:** strict `cccode`/`cccode-<target>` allowlist + optional Ed25519 signature verification (+ tests, openssl smoke) |
| D-008 | medium | Postinstall copied in place (interruption could corrupt) and said "OpenCode" | **Fixed:** stage → verify → rename swap; CCcode messages |
| D-009 | medium | README/INSTALLATION instructed upstream curl/brew/npm installs and claimed unverified platforms | **Fixed:** docs rewritten to verified npm flow + supported platforms |
| D-010 | medium | `cccode-check.yml` triggered only on stale stage branches; CCcode package tests not in CI | **Fixed:** final-readiness triggers, expanded filters, packaging job |
| D-011 | low | `THIRD_PARTY_NOTICES.md` said CCcode license undecided | **Fixed** |
| D-012 | low | Desktop/SSH package-name references to `@opencode/cli-*` | **Fixed** (renamed; desktop excluded from initial release regardless) |
| D-013 | high (test suite) | Stage 7 metadata/sidecar verification broke inherited updater-install tests (curl sidecar mock, tap-package expectations, fixture package name) | **Fixed:** fixture serves a real sidecar over written installer bytes; Homebrew cases aligned to refuse-upstream policy; 58 pass |
| D-014 | high | Manual release workflow never set `OPENCODE_VERSION`/`CHANNEL` (would stamp `0.0.0-detached-*` preview versions) and built unverified targets | **Fixed:** explicit version/channel, supported-target matrix, npm-pack staging job |
| D-015 | medium | Pack archive step required GNU tar (`--mtime=@0`); failed on Windows bsdtar after tarballs were written | **Fixed:** in-process deterministic ustar+gzip writer (header mtime 0 verified) |
| D-016 | medium | Linux binary cross-compiled from Windows embeds Windows paths; server-backed commands fail on Linux | **Fixed by process:** build Linux natively (Docker/CI Ubuntu); documented. Cross-built artifact discarded |
| D-017 | low | User-facing brand leaks ("Uninstall OpenCode", pair guidance `opencode …`, ACP/update messages) | **Fixed** |
| D-018 | low (test env) | TUI suite: 9 tests fail with Windows symlink `EPERM` in fixtures, 1 times out under load (1815/1840 pass) | Environmental on this host (no symlink privilege); pre-existing, TUI package untouched; green on Linux per Stage 7 |
| D-019 | low (test env) | Core/server/cli suites: run-dependent 30s timeouts under 3-suite parallel load, pwsh-alias spawns, busy OAuth callback ports | Same tests pass solo on Stage 7 HEAD and this HEAD (spot-verified); no code changed in those packages by this stage; hosted CI is authoritative (§12) |
| D-020 | high (CI) | Hosted unit runners have no `rg` on PATH, so source-run search/service tests fell through to a runtime ripgrep download blocked by the test network guard | **Fixed:** workflow installs pinned checksum-verified ripgrep 16.0.0 onto PATH before tests |
| D-021 | high (test, genuine) | Stage 1 rebrand changed service-lifecycle test's basic-auth username to `cccode`; server and all clients use protocol username `opencode`, so `/api/info` always 401'd and the suite could never settle on Linux (Windows skips it) | **Fixed:** test uses protocol username; verified in Docker (5/5) and hosted Ubuntu green |
| D-022 | medium (CI robustness) | Windows hosted flakes: shell-timeout test 200ms < pwsh cold start; daemon-background poll exhausted iterations; team/verify 5s default timeouts; atomic-rename EPERM retry window ~200ms; parallel suite load | **Fixed:** 5s shell timeout, deadline-based waits, 30s test timeouts for DB-backed CCcode suites, ~2s rename retry, sequential Windows phase 1 + cli alone on both OSes |

No unresolved critical or high-severity product defects remain.
Verification status summary: **Verified** — npm install/uninstall/reinstall
(Win+Linux), full CLI helps, core functional commands, live coding tasks
A–F, free-only eligibility, DB backup/check, migration, serve smoke,
signing-verification code paths (ephemeral key), artifact staging.
**Partially verified** — interactive TUI TTY driving (suites + serve UI
instead), team/checkpoint live multi-agent sessions (suites + binary
empty-states instead), update lifecycle across a real published feed
(mechanism-level tests instead). **Not verified** — macOS/ARM/musl/
baseline/desktop builds (excluded, §3). **Blocked by external
requirements** — public registry publish, production signing keys,
hosted feed, legal sign-off (§12).

## 14. Reproduction

```sh
bun install --frozen-lockfile
bun run check
bun turbo test --filter=@opencode/core --filter=@opencode/server \
  --filter=@opencode/cli --filter=@opencode/tui \
  --filter=@cccode/model-policy --filter=@cccode/team \
  --filter=@cccode/verify --filter=@cccode/audit --filter=@cccode/brand
# builds + pack: see §7 (Linux build must run on Linux)
# install smoke: publish the three tarballs to any scratch registry, then
#   npm install -g cccode --registry <scratch> && cccode --version
# live coding tasks (§8): set OPENROUTER_API_KEY, pick a model from
#   cccode models --free, run in disposable git repos, verify with node --test
```

Rollback: `git checkout cccode-stage-7` (Stage 7 HEAD `81e584c55a`) or
the `cccode-baseline-2.5.1` tag; runtime data is forward-only with
pre-migration backups, and older binaries refuse newer schemas rather
than corrupting them.

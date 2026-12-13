# CCcode — Stage 1 Record (F-01 Rebrand)

**Date:** 2026-12-13
**Branch:** `cccode-stage-0` (continued)
**Baseline tag:** `cccode-baseline-2.5.1` → `1bd6c99484c787138ee5055d111d6cd1f4b83e9e` (preserved, untouched)
**Scope:** product-boundary rebrand only. No Stage 2–7 features. Internal `@opencode/*` package
names, protocol identifiers, CLI commands/flags/aliases, TUI layout/colors/shortcuts, and all
engine behavior are preserved.

---

## 1. New CCcode identity

- **Brand source of truth:** new `@cccode/brand` package (`packages/brand`) — name `CCcode`,
  slug/binary `cccode`, env precedence helpers, database filename, update-feed resolution,
  legacy-sibling paths. Re-exported as `@opencode/util/brand` for existing consumers.
  Gate: `bun run brand-check` (curated identity surfaces must resolve through the brand).
- **Executable:** primary command is now `cccode`:
  - `packages/cli/package.json` bin: `cccode` first, legacy `opencode`/`opencode2` aliases kept;
    new shim `bin/cccode.cjs`; legacy shims fall back to the `cccode` binary in current packages.
  - Build/pack output binary renamed `opencode` → `cccode` (`script/build.ts`, `script/pack.ts`,
    `script/build-node.ts` → `cccode2-node`, `script/postinstall.mjs`, `Dockerfile`).
  - Root command name defaults to the brand binary (`cccode`), help now reads
    `USAGE cccode <subcommand> [flags] [<directory>]` / “CCcode command line interface”.
    Verified against Stage 0 baseline help captures: diff is branding-only plus the new
    `migrate` subcommand line; every flag/alias/argument is unchanged.
- **User-agent:** `App.useragent` and provider UAs now emit `cccode/…` (Google plan uses
  `cccode/<version>`); webfetch UA is `CCcode-User/1.0`.
- **TUI:** terminal titles `CCcode` / `CC | <session>` (main + mini), new CCcode ASCII
  logo (`packages/tui/src/logo.ts`, same cell layout/colors), mini splash mark `[C]` /
  `cc mini`, exit epilogue resume command `cccode -s …`, “Update CCcode” dialog.
  Layout, colors, panels, and shortcuts unchanged.
- **Desktop:** app IDs `ai.cccode.desktop[.dev|.beta]`, product names `CCcode[/Beta|Dev]`,
  deep-link schemes `cccode` (legacy `opencode` kept), RPM names `cccode[-beta|-dev]`,
  artifact `cccode-desktop-…`, bundled-CLI filenames `cccode-cli[.exe|-dev]`,
  `cccode-cli.version` (legacy version-file read fallback kept), package author `CCcode`
  (upstream homepage/email removed). Icons regenerated (original pixel “C” design):
  148 PNGs + `icon.icns`/`icon.ico` rebuilt per channel (dev/beta/prod), same dimensions.
- **Updater (fail-closed):** checks resolve only through `CCCODE_UPDATE_URL`
  (legacy `OPENCODE_UPDATE_URL` fallback). Unset ⇒ manual upgrade/check fails with a clear
  “No CCcode update feed is configured” error and auto-check logs a warning — the CLI can
  never fetch/install upstream OpenCode artifacts over a CCcode binary. WinGet and the legacy
  Homebrew Core `opencode` formula upgrade paths are refused. Curl installer URL derives
  from the configured feed (`<feed>/v2/install`).
- **Docs:** README header rewritten (CCcode fork-of-OpenCode attribution, no upstream
  badges/logo links). Localized desktop-updater strings had only the product-name token
  replaced (OpenCode → CCcode) across 63 locale files.

## 2. Paths, config, database, environment

| Surface | CCcode (new writes) | Legacy OpenCode (read fallback / migration source) |
|---|---|---|
| Config dir | `<XDG_CONFIG_HOME>/cccode` (+ `CCCODE_CONFIG_DIR`) | `<XDG_CONFIG_HOME>/opencode` read via discovery + `cccode migrate` |
| Data dir | `<XDG_DATA_HOME>/cccode` | sibling `opencode/` |
| State dir | `<XDG_STATE_HOME>/cccode` | sibling `opencode/` |
| Cache dir | `<XDG_CACHE_HOME>/cccode` | sibling `opencode/` (not migrated) |
| Tmp root | `<tmp>/cccode` | — |
| Database | `cccode.db` / `cccode-<channel>.db` in data dir | `opencode*.db` migrated by copy |
| Log files | `cccode[<channel>].log` in data `log/` | — |
| Config files | `cccode.json`, `cccode.jsonc` preferred | `opencode.json`, `opencode.jsonc` still load (lower priority) |
| Project config dir | `.cccode/` discovered first | `.opencode/` still discovered |
| System config | legacy system dirs unchanged (managed policy compat) | `/etc/opencode`, `C:\ProgramData\opencode`, MDM `ai.opencode…`, `HKLM\SOFTWARE\Policies\opencode` |

- **Environment:** `CCCODE_*` wins over `OPENCODE_*`. Implemented centrally: brand helpers
  (`databaseFilename`, `configDir`, `updateFeedURL`, `envValue`) plus a one-time startup
  alias in the CLI (`applyBrandEnvAliases` mirrors every set `CCCODE_*` into its
  `OPENCODE_*` counterpart so all existing readers honor the new prefix), and
  `CCCODE_TEST_HOME`/`CCCODE_CLI_CONFIG_CONTENT` honored first where read.
- **Config discovery:** `cccode.json(c)` outrank legacy names in global, system, overlay,
  and project directories; legacy files remain fully readable. Config *writes* target the
  last existing candidate or create `cccode.jsonc`. CLI `cli.json` reads fall back (read-only)
  to the legacy sibling file; writes always go to the CCcode file. The v1→current CLI config
  migration (`tui.json`/`kv.json`) also falls back to legacy sibling dirs.
- **Managed/system locations intentionally left legacy** in Stage 1 (no CCcode system-dir
  invention); documented as a compatibility decision, revisit with release packaging.

## 3. Migration (`cccode migrate`, new command)

Copy-only, explicit, resumable (`packages/cli/src/services/migrate.ts`):

- Copies legacy config/data/state trees into the CCcode siblings, **never overwriting**
  existing destination files and never modifying/deleting originals.
- Skips `auth.json` credential files (sign in again) and symlinks (not followed).
- Per-file temp-then-rename publishing: an interrupted run leaves only `.tmp` orphans;
  re-running resumes and is idempotent (second run copies 0).
- Custom (non-sibling) `CCCODE_*_DIR` locations are reported skipped with a reason.
- Handler warns to stop running servers first (databases are copied as plain files).

## 4. Test results (this Windows host; Bun 1.4.4 / Node 24.16.0)

Stage 0 baseline for comparison is recorded in `docs/cccode/STAGE0.md` §5. “Host” failures
below are pre-existing environment limits (no symlink privilege, no `mktemp`, WindowsApps
`pwsh` spawn, Bun watcher segfault) and are **not** described as passes.

| Check | Result |
|---|---|
| `bun run brand-check` | **PASS** |
| `bun run check` (lint + typecheck, 41 packages incl. `@cccode/brand`) | **PASS** |
| `bun turbo typecheck:tsc` (brand/util/core/cli/tui/desktop/gui-plugins) | **PASS** 7/7 |
| `bun run lint:changed` (GUI packages) | **PASS** — 0 problems |
| `@cccode/brand` tests | **PASS** 8/8 (new) |
| CLI `migrate` tests | **PASS** 4/4 (new; symlink sub-case early-returns on this host — untested here) |
| `packages/util` | **PASS** 213 pass, 1 skip, 0 fail (global-path expectations updated to `cccode`) |
| `packages/core` targeted (config discovery/config/normalization/policy) | **PASS** 131 pass, 3 skip, 0 fail (incl. new CCcode discovery test) |
| `packages/core` targeted (webfetch/models/google-ai-plan UA) | **PASS** (expectations updated to `cccode` UAs) |
| `packages/core` full suite | **Incomplete on this host** — same Bun watcher segfault as Stage 0 baseline; not re-run to completion. Linux CI required (below). |
| `packages/server` | Targeted fetch/flag-channel **PASS** after name expectations; full suite in Stage 0 passed — see doc history. No server behavior changed. |
| `packages/cli` full | 469 pass, 19 skip, **11 fail** — identical to Stage 0 baseline host fails (1× `mktemp` missing, 10× upgrade fixture spawn timeouts); +4 new migrate tests pass. All rebrand-caused failures found were fixed (help/path/updater expectations). |
| `packages/tui` full | 1811 pass, 15 skip, **9 fail** — identical to Stage 0 baseline (all 9 symlink `EPERM` fixture failures). Logo/title/splash/epilogue expectations updated and passing. |
| `packages/desktop` full | **PASS** 604 pass, 1 skip, 0 fail (builder identity expectations updated) |
| `packages/gui-plugins` full | **PASS** 2155 pass, 1 skip, 0 fail |
| Compiled binary (`bun run script/build.ts --single`, windows-x64) | **PASS** — `cccode.exe --version` prints `cccode v0.0.0-cccode-stage-0-…`; `--help` shows CCcode identity |
| Compiled-binary `cccode migrate` smoke (temp fixtures only) | **PASS** — copied 2 files, skipped `auth.json`, originals byte-identical, `debug paths` shows `…/cccode` dirs and `cccode-cccode-stage-0.db` |

Hosted CI has **not** run (push remains prohibited/disabled). Per Stage 1 governance,
**Stage 1 must not merge until hosted Linux baseline + required regression suites pass** —
the `cccode-check` workflow from Stage 0 covers lint/tsc + core/server/cli/tui units.

## 5. Compatibility summary

- CLI help diff vs baseline (root/run/upgrade): branding strings + `migrate` line only;
  commands, flags, aliases (`-c/-s/-p/-m/-f/-d/-H`), arguments, and exit codes unchanged.
- `opencode` binary aliases still launch CCcode (shim fallback to `cccode` binary;
  `opencode2` shim likewise).
- TUI: same layout/colors/panels/shortcuts; only logo art, titles, splash/epilogue
  command text, and a few prompt strings changed. Full TUI suite matches baseline results.
- Legacy `opencode.json(c)`, `.opencode/`, `OPENCODE_*`, and legacy global dirs remain
  readable; nothing is moved or deleted. Internal `@opencode/*` names untouched.

## 6. Unresolved issues

1. **Hosted Linux CI not yet run** (push disabled) — merge gate above.
2. **Full core suite cannot complete on this Windows host** (Bun watcher segfault +
   symlink/`pwsh` environment limits, identical in baseline). Targeted core suites pass.
3. **No CCcode update feed exists** — upgrades/checks fail closed by design until
   `CCCODE_UPDATE_URL` is configured at release time (Stage 7). WinGet/Homebrew-Core
   upgrade paths remain refused until CCcode packages exist there.
4. **System/managed config locations remain legacy** (`/etc/opencode`, ProgramData,
   MDM plist, Group Policy key) — deliberate compat choice for Stage 1.
5. **Symlink-skip branch of migration untested on this host** (no symlink privilege);
   covered logically + Windows CI will exercise it.
6. Desktop is built/tested only as far as unit suites + builder config here; packaged
   desktop smoke (signing/Gatekeeper/updates) belongs to release stages.

## 7. Rollback

Tag `cccode-baseline-2.5.1` is preserved and points at the pristine baseline commit.
`git switch --detach cccode-baseline-2.5.1` in this clone (or deleting the clone and
re-cloning `research/opencode`) fully recovers OpenCode 2.5.1. All nine research
repositories remain clean and unmodified; no push/publish/release occurred; no real
user config/data was touched (migration tests and smoke used temp fixtures only).

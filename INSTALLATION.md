# Installing CCcode

CCcode is a fork of OpenCode 2.5.1 (MIT) with free-model enforcement,
durable checkpoints, multi-agent teams, evidence-based verification, and
audit logging. The primary command is `cccode`; `opencode` and `opencode2`
remain as compatibility aliases.

## Supported platforms

| Platform | CLI binary | Status |
|---|---|---|
| Linux x64 (glibc/musl) | `cli-linux-x64` (+musl, baseline variants) | Built and verified in CI staging |
| Linux ARM64 | `cli-linux-arm64` (+musl) | Built in staging |
| Windows x64/ARM64 | `cli-windows-*` | Built in staging; developed/tested on Windows |
| macOS ARM64 | `cli-darwin-arm64` | Built in staging |
| macOS x64 | `cli-darwin-x64` (+baseline) | Built in staging (cross-compiled from ARM runner) |

Verified means: the binary builds from a clean checkout, passes artifact
verification, and the CLI/TUI test suites pass on Linux/Windows. macOS
binaries are cross-compiled; first maintainer-run smoke test on each macOS
variant is still recommended before announcing support.

## Requirements

- No paid model account is required: CCcode enforces **free-only** model
  selection. Unknown-cost and paid models are ineligible, expired free
  promotions expire, and production builds cannot disable this
  (`CCCODE_FREE_ONLY=0` is honored only on local/dev channels and in tests).
  Free availability still depends on provider catalogs/quotas — run
  `cccode models --free` and `cccode models --why provider/model` to inspect.
- A provider credential for at least one free model (configure with your
  provider of choice as you would in OpenCode).
- Bun 1.4.4 / Node 24 are only needed to *build from source*.

## Install from a release artifact

1. Download the artifact for your platform plus `SHA256SUMS.txt` and
   `provenance.json` from the release page.
2. Verify: `sha256sum -c SHA256SUMS.txt` (or `shasum -a 256 -c` on macOS,
   `Get-FileHash` on Windows PowerShell).
3. Unpack and put the `bin` directory on your `PATH` (`cccode` binary),
   or install the desktop app from its platform installer when published.

## Build from source

```sh
git clone <cccode-repo>
cd CCcode
bun install --frozen-lockfile
bun run check          # lint + typecheck
bun run --cwd packages/cli build -- --single   # host-target binary in packages/cli/dist/
```

For reproducible artifacts, build at a fixed absolute path in two clean
checkouts and compare `SHA256SUMS.txt` (see `docs/cccode/STAGE7.md`):
same-path rebuilds are byte-identical; cross-path builds differ only in
embedded absolute source paths.

## First run

1. `cccode` — starts the TUI. On first launch, configure a provider
   (free models only are selectable in production builds).
2. `cccode models --free` — eligible models; `cccode models --why provider/model`
   explains eligibility, promotion expiry, and unknown-quota caveats.
3. Data lives under your platform state dir (`<state>/cccode/…`):
   config `cccode.json` (legacy `opencode.json` still read), core DB,
   plus `checkpoint.db`, `team.db`, `verify.db`, `audit.db` created lazily.

## Migrating from OpenCode

`cccode migrate` copies legacy OpenCode config/data/state into CCcode
paths. It is copy-only (originals untouched), never overwrites existing
CCcode files, skips `auth.json` credentials (sign in again), skips
symlinks, and is idempotent — safe to re-run after interruption. Stop any
running server first so databases are not copied mid-write.

## Updating

CCcode updates are **fail-closed**: without a configured CCcode update
feed (`CCCODE_UPDATE_URL`), `cccode upgrade` refuses instead of ever
fetching upstream OpenCode artifacts. With a feed configured, release
metadata is validated (CCcode package names only, no downgrades) and
curl-method installers must match the feed's `install.sha256` sidecar
before execution. Package-manager installs (npm/brew/etc.) verify through
the manager's own integrity checks. See `docs/cccode/STAGE7.md` §11.

## Uninstalling

Remove the binary/package (and PATH entries). Your data under
`<state>/cccode`, `<data>/cccode`, and config dirs is **kept** unless you
delete it yourself. For complete removal, delete those directories after
backing up anything you need (`cccode db backup`).

## Troubleshooting

- `cccode db check` — integrity + schema versions for all databases.
- `cccode db backup` — consistent backups of every CCcode database
  (also taken automatically before schema migrations).
- `cccode audit verify` — hash-chain + sqlite integrity of the audit log.
- `cccode audit list --type permission` — recent permission decisions.
- A database newer than the binary supports is refused (never deleted):
  upgrade CCcode, or restore from `backups/` next to the database file.

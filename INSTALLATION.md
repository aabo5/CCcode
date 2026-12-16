<pre align="center">
 ███         █████████    █████████                        █████
░░░███      ███░░░░░███  ███░░░░░███                      ░░███
  ░░░███   ███     ░░░  ███     ░░░   ██████   ██████   ███████   ██████
    ░░░███░███         ░███          ███░░███ ███░░███ ███░░███  ███░░███
     ███░ ░███         ░███         ░███ ░░░ ░███ ░███░███░███ ░████████
   ███░   ░░███     ███░░███     ███░███  ███░███░███ ░███░███ ░████
 ███░      ░░█████████  ░░█████████ ░░██████ ░░██████ ░░████████░ ██████
░░░         ░░░░░░░░░    ░░░░░░░░░   ░░░░░░   ░░░░░░   ░░░░░░░░  ░░░░░░
</pre>

# Installing CCcode

CCcode is a fork of OpenCode 2.5.1 (MIT) with free-model enforcement,
durable checkpoints, multi-agent teams, evidence-based verification, and
audit logging. The primary command is `cccode`; `opencode` and `opencode2`
remain as compatibility aliases.

## Install with npm (recommended)

```bash
npm install -g cccode-cli
cccode --version
cccode
```

The `cccode-cli` package is a small launcher package with platform-specific
optional dependencies (`cccode-windows-x64`, `cccode-linux-x64`). Its
postinstall script selects the binary for your OS/CPU, verifies that it
runs (`--version`), and only then swaps it into place — an interrupted
install never leaves a truncated binary behind, and a failed install
leaves any previous installation intact. No Bun, repository clone, or
compiler is needed; Node.js/npm only runs the installer.

> On the newest npm versions, if installation warns that install scripts
> were blocked (`npm warn install-scripts`), re-run with
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

Uninstall and reinstall work normally:

```bash
npm uninstall -g cccode-cli
npm install -g cccode-cli
```

Your data under the CCcode state/data/config directories is kept across
uninstall/reinstall unless you delete it yourself.

## Supported platforms

| Platform | npm package | Status |
|---|---|---|
| Windows x64 | `cccode-windows-x64` | **Supported** — runtime-tested |
| Linux x64 (glibc) | `cccode-linux-x64` | **Supported** — runtime-tested |
| Linux ARM64, musl, baseline (no-AVX2) variants | — | Not in the initial release |
| Windows ARM64 | — | Not in the initial release |
| macOS ARM64 / x64 | — | Not in the initial release |

Only platforms whose binaries passed runtime tests (install, launch,
CLI, server-backed commands, database persistence) are published.
An x64 CPU with AVX2 is required by the initial builds (the installer
verifies the binary actually runs before accepting it).

## Requirements

- No paid model account is required: CCcode enforces **free-only** model
  selection. Unknown-cost and paid models are ineligible, expired free
  promotions expire, and production builds cannot disable this
  (`CCCODE_FREE_ONLY=0` is honored only on local/dev channels and in tests).
  Free availability still depends on provider catalogs/quotas — run
  `cccode models --free` and `cccode models --why provider/model` to inspect.
- A provider credential for at least one free model (configure with your
  provider of choice as you would in OpenCode, e.g.
  `OPENCODE_API_KEY` for OpenCode Zen or `OPENROUTER_API_KEY` for
  OpenRouter free models).
- Bun 1.4.4 / Node 24 are only needed to *build from source*.

## Install from a release artifact

1. Download the platform tarball (`cccode-<target>-<version>.tgz`) plus
   `SHA256SUMS.txt` and `provenance.json` from the release page.
2. Verify: `sha256sum -c SHA256SUMS.txt` (or `shasum -a 256 -c` on macOS,
   `Get-FileHash` on Windows PowerShell).
3. `npm install -g ./cccode-cli-<version>.tgz ./cccode-<target>-<version>.tgz`
   installs the same launcher + binary pair as the registry package, or
   unpack the standalone `cccode-linux-<arch>.tar.gz` archive and put the
   extracted `cccode` binary on your `PATH`.

## Build from source

```sh
git clone <cccode-repo>
cd CCcode
bun install --frozen-lockfile
bun run check          # lint + typecheck

# Always set the release version/channel explicitly; without them the
# build stamps a preview version (0.0.0-<branch>-<timestamp>).
OPENCODE_VERSION=2.6.0 OPENCODE_CHANNEL=latest OPENCODE_TARGET=windows-x64 \
  bun run --cwd packages/cli script/build.ts --single --outdir=dist-win
OPENCODE_VERSION=2.6.0 OPENCODE_CHANNEL=latest OPENCODE_TARGET=linux-x64 \
  bun run --cwd packages/cli script/build.ts --single --outdir=dist-linux
bun run --cwd packages/cli pack   # after merging both cli-* dirs into packages/cli/dist/
```

Build each target on its own OS: a Linux binary cross-compiled from a
Windows host embeds Windows absolute paths and its server fails at
runtime, while the Windows binary must be built on Windows. The release
workflow (`.github/workflows/cccode-release.yml`, manual dispatch only)
builds `linux-x64` on Ubuntu and `windows-x64` on Windows, then packs
the npm tarballs as staged artifacts — it never publishes.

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

The background service uses a fixed port per channel on each machine
(`cccode service status` shows it). If you run an isolated CCcode home
(e.g. a test `HOME`) on a machine where that port is already taken, give
it its own port first: `cccode service set port <free-port>`.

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
metadata is validated (CCcode package names only — `cccode` /
`cccode-<target>` — and no downgrades) and curl-method installers must
match the feed's `install.sha256` sidecar before execution.
Package-manager installs (npm/brew/etc.) verify through the manager's own
integrity checks plus CCcode's post-install version check.

To additionally authenticate feed responses with signatures, configure
`CCCODE_UPDATE_PUBLIC_KEY` (base64 SPKI DER Ed25519 public key). When it
is set, the updater requires:

- `metadata.signature` in the release response — a raw Ed25519 signature
  (base64) over the UTF-8 message `<package>@<version>`, and
- `<feed>/v2/install.sha256.sig` for curl installs — a raw Ed25519
  signature (base64) over the lowercase SHA-256 hex digest string.

Operators generate a key pair with any Ed25519 tool, e.g.
`openssl genpkey -algorithm ED25519 -out release.key` +
`openssl pkey -in release.key -pubout -outform DER | base64 -w0` for the
public key, and `openssl pkeyutl -sign -rawin -inkey release.key` over
the messages above. The private key never leaves the release operator;
no production key is configured in this repository. See
`docs/cccode/STAGE7.md` §10 and `docs/cccode/FINAL_PRODUCTION_READINESS.md`.

## Project memory

CCcode keeps a local, project-scoped memory inspired by MemSearch (MIT):
when a session finishes a turn, an extractive, secret-redacted summary —
your ask, the assistant's outcome, and the tools used — is appended to
`.cccode/memory/<date>.md` in the project directory. Markdown is the
source of truth: readable, editable, and version-controllable. Search is
local BM25 over those files; no server, embeddings service, or network is
involved, and no LLM call is made to summarize (extraction is deterministic).

```bash
cccode memory search redis cache   # find past work by keywords
cccode memory list                 # list memory sections, newest first
cccode memory add --text "Deploys happen on Fridays"
```

The agent also gets `memory_search`, `memory_get`, and `memory_add` tools,
and relevant snippets are recalled automatically when your prompt references
past work ("what did we decide…", "last time…"). Switch providers any time via
`/connect` (see Providers & API keys) and `/models`. Disable capture and
recall with `CCCODE_MEMORY=off`.

## Uninstalling

`npm uninstall -g cccode-cli` (or remove the binary/package and PATH
entries). Your data under `<state>/cccode`, `<data>/cccode`, and config
dirs is **kept** unless you delete it yourself. For complete removal,
delete those directories after backing up anything you need
(`cccode db backup`). The app's own `cccode uninstall` command cleans up
the background service, caches, and shell PATH entries.

## Troubleshooting

- `npm error EEXIST ... file already exists` on install: a previous global
  OpenCode (`@opencode/cli`) owns the `opencode`/`opencode2` command shims
  that CCcode also installs as compatibility aliases. To use it alone,
  remove it first with `npm uninstall -g @opencode/cli`, then install
  CCcode again. (Do not use `npm install -g --force` to overwrite the
  shims.)
- Running CCcode and OpenCode side by side: install them into **separate
  npm prefixes** so their `opencode` shims never collide, e.g.
  `npm install -g @opencode/cli` (default prefix) plus
  `npm install -g cccode-cli --prefix ~/.cccode/npm-prefix`, and put only
  the CCcode prefix **after** your existing npm prefix on `PATH` — then
  `cccode` resolves to CCcode and `opencode` to upstream OpenCode. Their
  background services use different default ports (CCcode `28883` on
  Windows, OpenCode `28894`), separate config/data/state directories, and
  `cccode migrate` imports your OpenCode provider sign-ins (credential
  rows) so free-tier limits follow your account instead of a fresh
  unauthenticated quota. If a service port is ever taken anyway, move
  CCcode's with `cccode service set port <free-port>`.
- "Free usage limit reached" in CCcode while the same account works in
  OpenCode: older CCcode builds sent a `cccode/...` User-Agent, which the
  Zen gateway treats as a non-OpenCode client and limits to the guest free
  quota. Fixed in 2.5.3 (the client identity is `opencode/...` again);
  meanwhile run `cccode migrate` so your OpenCode sign-in is imported, and
  prefer a non-Zen free model (see `cccode models --free`) on older builds.
- `cccode db check` - integrity + schema versions for all databases.
- `cccode db backup` — consistent backups of every CCcode database
  (also taken automatically before schema migrations).
- `cccode audit verify` — hash-chain + sqlite integrity of the audit log.
- `cccode audit list --type permission` — recent permission decisions.
- `cccode service status` / `cccode service set port <port>` — if the
  fixed service port is taken by another process.
- A database newer than the binary supports is refused (never deleted):
  upgrade CCcode, or restore from `backups/` next to the database file.

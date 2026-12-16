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

<h1 align="center">CCcode</h1>

<p align="center"><strong>The free-model AI coding agent.</strong></p>

<p align="center">
  <a href="https://www.npmjs.com/package/cccode-cli"><img alt="npm version" src="https://img.shields.io/npm/v/cccode-cli?style=flat-square"></a>
  <a href="https://github.com/aabo5/CCcode/releases/tag/v2.6.0"><img alt="GitHub release" src="https://img.shields.io/github/v/release/aabo5/CCcode?style=flat-square&label=release"></a>
  <a href="https://github.com/aabo5/CCcode/actions/workflows/cccode-check.yml"><img alt="CI status" src="https://img.shields.io/github/actions/workflow/status/aabo5/CCcode/cccode-check.yml?style=flat-square&branch=final-readiness&label=CI"></a>
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue?style=flat-square">
</p>

<p align="center">
  CCcode is a fork of <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT) with<br>
  free-model enforcement, durable checkpoints, multi-agent teams, evidence-based verification,<br>
  and a hash-chained audit log. The command is <code>cccode</code>; legacy <code>opencode</code>/<code>opencode2</code> remain as compatibility aliases.
</p>

<p align="center">
  <a href="README.md">English</a> |
  <a href="README.zh.md">简体中文</a> |
  <a href="README.zht.md">繁體中文</a> |
  <a href="README.ko.md">한국어</a> |
  <a href="README.de.md">Deutsch</a> |
  <a href="README.es.md">Español</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.it.md">Italiano</a> |
  <a href="README.da.md">Dansk</a> |
  <a href="README.ja.md">日本語</a> |
  <a href="README.pl.md">Polski</a> |
  <a href="README.ru.md">Русский</a> |
  <a href="README.bs.md">Bosanski</a> |
  <a href="README.ar.md">العربية</a> |
  <a href="README.no.md">Norsk</a> |
  <a href="README.br.md">Português (Brasil)</a> |
  <a href="README.th.md">ไทย</a> |
  <a href="README.tr.md">Türkçe</a> |
  <a href="README.uk.md">Українська</a> |
  <a href="README.bn.md">বাংলা</a> |
  <a href="README.gr.md">Ελληνικά</a> |
  <a href="README.vi.md">Tiếng Việt</a>
</p>

<p align="center">
  <img src=".github/assets/cccode-install.png" alt="CCcode terminal: installing cccode-cli and running cccode commands" width="860">
</p>

---

## Installation

CCcode is distributed as the npm package **`cccode-cli`** (the bare `cccode`
name is unavailable on npm). Supported platforms: **Windows x64** and
**Linux x64 (glibc)** on an AVX2-capable CPU.

### 1. Install with npm (recommended)

You need Node.js/npm. No Bun, repository clone, or compiler is required —
npm only runs the installer, which verifies the platform binary before
swapping it into place.

```bash
npm install -g cccode-cli
```

> [!TIP]
> On the newest npm versions, if installation warns that install scripts
> were blocked, re-run with
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### 2. Verify the installation

```bash
cccode --version   # expected: cccode v2.6.0
```

### 3. Run CCcode

```bash
cd your-project
cccode
```

On first launch, configure a provider with at least one **free** model.
Production builds enforce free-only model selection: paid and
unknown-cost models are ineligible. Inspect what is eligible with:

```bash
cccode models --free
cccode models --why provider/model   # explains each eligibility decision
```

### Alternative: curl installer (Linux)

```bash
curl -fsSL https://aabo5.github.io/CCcode/v2/install | bash
```

This installs to `~/.cccode/bin` and updates through the signed CCcode
update feed. On Windows, use the npm install above.

### Update & uninstall

```bash
cccode upgrade                  # signed update feed (npm or curl installs)
npm install -g cccode-cli@latest
npm uninstall -g cccode-cli     # your CCcode data is kept unless you delete it
```

### Release artifacts & build from source

Download the launcher/platform tarballs plus `SHA256SUMS.txt` and
`provenance.json` from the [v2.5.2 GitHub release](https://github.com/aabo5/CCcode/releases/tag/v2.6.0),
verify the checksums, then install the tarballs with npm. For the full
guide — verified checksums, supported-platform matrix, first-run notes,
and building from source — see **[INSTALLATION.md](INSTALLATION.md)**.

> [!NOTE]
> The desktop app is not part of the initial CLI release (its installers
> still need production signing/notarization). Use the CLI above.

---

## Features

- **Free-only by construction** — production builds only allow models
  with verified zero cost; eligibility, promotions, and refusals are
  explainable via `cccode models --why`.
- **Durable checkpoints** — task journals with side-effect classification
  and safe recovery instead of blind replay.
- **Multi-agent teams** — dependency-gated task graphs, provenance-framed
  messaging, worktree isolation, and gated merges.
- **Evidence-based verification** — completion gates backed by
  requirement/evidence records and code-state fingerprinting.
- **Audit log** — hash-chained local audit trail with permission presets,
  secret redaction, and retention purges that never delete audit records.
- **Project memory** — local Markdown summaries of completed sessions under `.cccode/memory/`, searchable with `cccode memory search`; no server or cloud required.
- **Signed updates** — the update feed and installer are Ed25519-signed
  and verified before anything is applied.

## Commands

<p align="center">
  <img src=".github/assets/cccode-help.png" alt="cccode --help output" width="860">
</p>

| Command | What it does |
|---|---|
| `cccode models --free` | List eligible free models |
| `cccode audit list` / `verify` | Inspect and verify the audit log |
| `cccode team list` / `status` | Inspect agent teams |
| `cccode db check` / `backup` | Check and back up all CCcode databases |
| `cccode memory search/list` | Search and manage project memory |
| `cccode service status` | Show the background server |
| `cccode upgrade` | Update via the signed CCcode feed |
| `cccode run "<message>"` | Run a one-shot task from the shell |

Run `cccode --help` for the full command reference.

---

## Documentation

- **[INSTALLATION.md](INSTALLATION.md)** — exact install, update, uninstall, and build-from-source guide
- **[docs/cccode/FINAL_PRODUCTION_READINESS.md](docs/cccode/FINAL_PRODUCTION_READINESS.md)** — release validation record for 2.5.2
- **[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)** — upstream and dependency notices

## Contributing

Issues and pull requests are welcome on [GitHub](https://github.com/aabo5/CCcode).
Please read [CONTRIBUTING.md](CONTRIBUTING.md) before submitting a pull request.

## License & upstream

CCcode is released under the MIT license (see [LICENSE](LICENSE)). It is a
fork of [OpenCode](https://github.com/anomalyco/opencode) 2.5.1 (MIT);
internal `@opencode/*` package names are preserved for compatibility.
CCcode is an independent project and is not affiliated with the OpenCode
team.

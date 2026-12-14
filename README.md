<p align="center">
  <strong>CCcode</strong>
</p>
<p align="center">The open source AI coding agent.</p>
<p align="center">
  CCcode is a fork of <a href="https://github.com/anomalyco/opencode">OpenCode</a> 2.5.1 (MIT),
  rebranded at the product boundary. Internal <code>@opencode/*</code> package names are preserved
  in release 1; the primary command is <code>cccode</code> (the legacy <code>opencode</code> command
  remains as a compatibility alias). See <code>THIRD_PARTY_NOTICES.md</code> and
  <code>docs/cccode/STAGE0.md</code>.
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

[![OpenCode Terminal UI](services/site/public/v1/docs/assets/lander/screenshot.png)](https://opencode.ai)

---

### Installation

```bash
npm install -g cccode-cli
cccode
```

The npm package installs a self-contained `cccode` binary for your platform
(no Bun or development environment needed; Node.js/npm only runs the
installer). Supported platforms for this release: **Windows x64** and
**Linux x64 (glibc)** — see [INSTALLATION.md](INSTALLATION.md) for details,
including checksum-verified release artifacts and building from source.

> [!TIP]
> On the newest npm versions, if installation warns that install scripts
> were blocked, re-run with
> `npm install -g --allow-scripts=cccode-cli cccode-cli`.

### Desktop App

The CCcode desktop app is not part of the initial npm release (its
installers still need production code-signing/notarization). Use the CLI
above; legacy `opencode`/`opencode2` commands remain available as
compatibility aliases.

#### Installation Directory

The curl installer installs CCcode to `$HOME/.cccode/bin`.

### Agents

OpenCode includes two built-in agents you can switch between with the `Tab` key.

- **build** - Default, full-access agent for development work
- **plan** - Read-only agent for analysis and code exploration
  - Denies file edits by default
  - Asks permission before running bash commands
  - Ideal for exploring unfamiliar codebases or planning changes

Also included is a **general** subagent for complex searches and multistep tasks.
This is used internally and can be invoked using `@general` in messages.

Learn more about [agents](https://opencode.ai/docs/agents).

### Documentation

For more info on how to configure OpenCode, [**head over to our docs**](https://opencode.ai/docs).

### Contributing

If you're interested in contributing to OpenCode, please read our [contributing docs](./CONTRIBUTING.md) before submitting a pull request.

### Building on OpenCode

If you are working on a project that's related to OpenCode and is using "opencode" as part of its name, for example "opencode-dashboard" or "opencode-mobile", please add a note to your README to clarify that it is not built by the OpenCode team and is not affiliated with us in any way.

---

**Join our community** [Discord](https://discord.gg/opencode) | [X.com](https://x.com/opencode)

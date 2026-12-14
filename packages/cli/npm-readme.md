# CCcode

CCcode is an open-source AI coding agent for the terminal — a fork of
OpenCode 2.5.1 (MIT) with free-model enforcement, durable checkpoints,
multi-agent teams, evidence-based verification, and audit logging.

## Install

```bash
npm install -g cccode-cli
cccode --version   # verify: cccode v2.5.2
cccode
```

Update with `cccode upgrade` (or `npm install -g cccode-cli@latest`) and
remove with `npm uninstall -g cccode-cli`; your CCcode data is kept unless
you delete it yourself.

No development environment is required: the package installs a
self-contained binary for your platform (`cccode-windows-x64` on Windows,
`cccode-linux-x64` on Linux glibc systems) and exposes the `cccode`
command. Node.js/npm is only needed to run the installer.

Supported platforms for this release: Windows x64 and Linux x64 (glibc).
Other platforms are not yet supported by the npm package.

## Usage

```bash
cccode            # start the terminal UI
cccode run "fix the failing tests"
cccode models --free
cccode models --why provider/model
cccode --help
```

CCcode enforces a **free-only model policy**: in production builds, only
models whose catalog pricing is verifiably zero (or covered by an active
zero-cost promotion) can be called. Paid and unknown-cost models are
refused before any request is made. Configure a provider credential for a
free model to get started.

Legacy `opencode` and `opencode2` commands remain available as
compatibility aliases for `cccode`.

## License

MIT. CCcode is built on OpenCode 2.5.1 (MIT); third-party license texts
and notices ship in `THIRD_PARTY_NOTICES.md` inside this package.

# CCcode — Stage 7 Record (Release Engineering and Production Readiness)

**Date:** 2026-12-13
**Branch:** `cccode-stage-7` (from approved Stage 6 HEAD `55fc6a6a90`)
**Baseline tag:** `cccode-baseline-2.5.1` (preserved)
**Scope:** release engineering only. Nothing was pushed, published, signed
with production credentials, or uploaded anywhere.

---

## 1. Release architecture (unchanged application)

OpenCode remains the engine; CCcode release artifacts are the existing
multi-target Bun-compiled CLI (`cccode` binary, legacy `opencode`/
`opencode2` aliases preserved), the existing desktop app (identity already
rebranded in Stage 1; packaging configuration inherited and unchanged by
design here), and npm-packable packages for source installs. Compatibility
(config discovery incl. legacy `opencode.json`, `CCCODE_*`/`OPENCODE_*` env
aliases, data isolation, free-only enforcement, audit/checkpoint/team/
verify DBs) is retained exactly as in Stages 1–6.

## 2. Release-readiness matrix

| Area | Status | Evidence / notes |
|---|---|---|
| Build | **Complete** | Clean-checkout builds in container (frozen lockfile); single-target builds byte-identical at fixed path (§4) |
| Packaging | **Partially complete** | CLI per-target artifacts build+verify; desktop inherits upstream packaging (identity rebranded Stage 1) — desktop installer signing/notarization needs maintainer credentials (§10) |
| CLI | **Complete** | `cccode` primary binary, aliases, `--version`/`--help` verified on built artifact (Linux) |
| TUI | **Complete** | Suites green Linux (1838✓); terminal behavior inherited from OpenCode, verified via suite + built-binary smoke |
| Desktop | **Partially complete** | Tests green (599✓ Linux in stabilization); app branding/IDs Stage 1; installer signing external (§10) |
| Dependencies | **Complete with notes** | 1082-package inventory generated; 1 manifest-undeclared (MIT LICENSE file present); MPL/CC-BY-SA items documented (§6) |
| Security (signing/provenance/update) | **Partially complete** | Checksums+provenance+fail-closed signing infra implemented; production signing needs external key setup (§9) |
| Configuration/migration | **Complete** | Copy-only migrate verified E2E on built binary |
| Databases | **Complete** | Pre-migration VACUUM INTO backups wired into all 4 stores + `cccode db backup|check` |
| Updates | **Partially complete** | Fail-closed feed, metadata validation, installer checksum verification implemented+tested; no public feed exists yet (operator action) |
| Documentation | **Complete** | INSTALLATION.md, SECURITY.md, CHANGELOG.md, README, this record |
| CI | **Partially complete** | `cccode-check.yml` (existing) + new manual-only `cccode-release.yml`; hosted runs await push authorization |
| Licensing | **Complete with legal-review notes** | LICENSE (CCcode MIT + preserved upstream), THIRD_PARTY_NOTICES (OpenCode, checkpoint-orchestrator, ensemble, background-tasks full texts), dependency inventory |

## 3. Build system

Existing Bun pipeline (`packages/cli/script/build.ts`): multi-target
compile (linux/darwin/windows × arm64/x64 × glibc/musl/baseline),
`verifyArtifact` + `NativeArch.verify` per target, models snapshot and
ripgrep/pty native embedding, sourcemaps only on dev/local channels.
Toolchain pinned by lockfile (`bun install --frozen-lockfile` in CI and
release workflow). Version/channel come from `@opencode/script`
(env-overridable: `OPENCODE_VERSION`/`OPENCODE_CHANNEL` — set explicitly in
reproducibility builds). Clean-checkout build verified in container from
`git archive` (no `.git`, no node_modules, no developer paths).

## 4. Reproducibility results

Built `linux-x64` twice from clean archives in one container
(Bun 1.4.4, Node 24.16.0, frozen lockfile):

- Different checkout paths (`/tmp/build-a` vs `/tmp/build-b`): same size
  (276,551,856 bytes), hashes differ in **2,860 bytes** — embedded absolute
  source paths only.
- Same path, rebuilt from clean: **byte-identical**
  (`5f0df35041bf00be41a3a25660bd10ac321fb54d2b495320b2516e8176db956b`).

Verdict: builds are reproducible given identical toolchain, lockfile, and
checkout path (CI workspaces are path-stable). Cross-path divergence is
path embedding by the Bun compiler, documented rather than papered over;
release provenance records the source commit so artifacts are attributable
even where hashes differ by path.

## 5. Supported platforms

CLI binaries: linux x64/arm64 (glibc+musl, baseline variants), windows
x64/arm64, darwin arm64/x64 — all defined by the existing build matrix and
built in the release workflow. *Verified by execution in this stage:*
linux-x64 (built binary smoked end-to-end). Windows: developed and
full-suite tested on the Windows host throughout Stages 0–6 (binary smoke
from Stage 1). macOS: cross-compiled in CI staging; maintainer smoke test
on macOS hardware is still recommended before announcing macOS support —
not claimed as verified here.

## 6. Distribution artifacts and dependency audit

Artifacts per target: `bin/cccode` (276MB linux-x64, includes embedded
app archive, native deps, models snapshot) + generated `package.json`.
Inspection: no research-repo strings (`checkpoint-orchestrator`,
`opencode-ensemble`, `opencode-background-tasks`, `oh-my-openagent`,
`opencode-model-router`, `zoo-code` all absent), no developer paths
(`/Users/abdel` absent; `C:\Users\silvi\.cargo` hits are upstream Rust
dependency panic strings; `agent-memory` hits are upstream home-memory
internals, not the research repo). Desktop: inherited packaging, identity
from Stage 1.

Dependency inventory (`docs/cccode/DEPENDENCY_LICENSES.md`, generated by
`script/dependency-inventory.ts` from the installed store): **1082 unique
packages** — MIT 826, ISC 90, Apache-2.0 46, MPL-2.0 37, BSD 47, BlueOak
17, assorted permissive singletons. Items requiring notes (not blockers):
`xmlhttprequest-ssl@2.1.2` (MIT LICENSE file shipped, manifest field
absent), `commonmark-spec` (CC-BY-SA-4.0 — spec/test data, not runtime
code), MPL-2.0 native binaries (lightningcss/axe-core — file-level
copyleft; distribution must keep their notices/source availability per
MPL terms, tracked in the inventory). `bun install` postinstall scripts:
3 blocked by Bun trust policy in clean installs (ast-grep, parcel-watcher,
sharp) — builds explicitly reinstall needed natives; no unexpected
install-script network behavior observed beyond the build's own pinned
asset downloads (ripgrep, opentui, pty), whose checksums the build script
verifies. No dependency upgrades were made this stage (compatibility with
the frozen OpenCode baseline takes precedence; upgrades are per-item work).

## 7. Licensing results

- `LICENSE`: CCcode MIT grant (Copyright 2026 CCcode contributors) +
  preserved upstream OpenCode MIT text.
- `THIRD_PARTY_NOTICES.md`: full MIT texts for OpenCode (root LICENSE),
  checkpoint-orchestrator, opencode-ensemble, opencode-background-tasks;
  register entries flipped to included with port scopes.
- Excluded and verified absent from artifacts: opencode-model-router
  (unlicensed), oh-my-openagent (SUL-1.0), Zoo-Code, agent-memory research
  code. These remain blocked from distribution use unless licensing is
  independently resolved — flagged for legal review, not silently included.
- MPL-2.0/CC-BY-SA items above require maintainer confirmation of
  distribution notice handling before public release (non-blocking for
  internal staging).

## 8. Signing status

**Not signed.** Infrastructure: `script/release-artifacts.ts` +
`cccode-release.yml` implement fail-closed minisign signing — with
`RELEASE_SIGN=1` and no key/minisign binary it exits nonzero and refuses
to mark artifacts signed; provenance records `signing.status` truthfully
(`not-configured` by default). Remaining manual setup (external,
documented): generate/store a minisign secret key in CI secrets
(`RELEASE_SIGNING_KEY`), install minisign on runners (workflow does this
when `sign=true`), publish the public key with release notes. Desktop
code-signing/notarization (Apple Developer ID / Windows Authenticode) is
likewise external credential work, inherited upstream configs untouched.

## 9. Build provenance

`provenance.json` per staged artifact set: version, channel, source
commit (git SHA), upstream baseline (OpenCode 2.5.1 @ 1bd6c99484),
builtAt (SOURCE_DATE_EPOCH-aware), builder identity, toolchain
(Bun/Node versions), signing status, per-artifact SHA-256 + size.
`SHA256SUMS.txt` in `sha256sum` format alongside. Verified locally in
container (staging run + fail-closed sign check exited 1 as designed).

## 10. Update architecture

Preserved fail-closed core: no feed configured ⇒ `cccode upgrade` refuses
and never fetches upstream OpenCode artifacts. Hardened this stage
(`update-verify.ts`, unit-tested):
- Release metadata must be a CCcode distribution package
  (`@cccode/*` or `@opencode/cli*`); the upstream `opencode` package and
  wildcards are rejected.
- Versions must parse (shared parser) and must not downgrade.
- Curl installs must match the feed's `install.sha256` sidecar
  (computed locally, timing-safe compare) before the installer executes;
  missing/mismatching checksum aborts.
- Package-manager paths (npm/pnpm/yarn/bun/brew) rely on those managers'
  integrity checks, with the existing post-install version verification
  retained; Windows binary retention (hardlink) already preserves the
  running copy during replacement.
Channels: build channel is compiled in (`latest` stable default; preview/
dev only via explicit build env) — no silent channel switching.
Rollback: previous installation is retained by the package manager /
hardlink retention until the new binary runs; app data is never touched by
updates; DB migrations are forward-only with pre-migration backups (§12),
and older binaries refuse newer schemas instead of corrupting them.

## 11. CI workflows

- `cccode-check.yml` (Stage 0, trigger extended in stabilization): lint +
  official-tsc typecheck, then core/server/cli/tui unit tests on
  ubuntu+windows.
- `cccode-release.yml` (new): **manual dispatch only**, `contents: read`,
  pinned actions (checkout by SHA from existing workflows, upload-artifact
  by SHA), frozen install, typecheck, per-target build
  (linux x64/arm64, windows x64, darwin arm64 + x64 cross), checksum/
  provenance staging, artifact upload for review (30-day retention).
  **No publish/release step exists.** Signing is a separate opt-in input
  gated on secrets; PRs cannot trigger it or see secrets.
Hosted runs still require push authorization (not assumed here); the same
commands were executed locally/in-container for this record.

## 12. Database migration safeguards

All stores (core, checkpoint, team, verify, audit) now take a consistent
`VACUUM INTO` backup (`<db>.v<N>.<timestamp>.bak` in sibling `backups/`)
before any schema upgrade; backup failure aborts migration. Newer-schema
DBs are refused, never deleted. `cccode db backup` backs up every CCcode
database on demand; `cccode db check` reports integrity + schema versions
for checkpoint/team/verify/audit/core. Legacy OpenCode migration remains
copy-only/idempotent/auth-skipping (E2E-verified on the built binary).

## 13. Installation experience

`INSTALLATION.md` (platforms, requirements incl. free-only expectations,
install-from-artifact with checksum verification, source build, first run,
OpenCode migration, updating, uninstall with data preservation,
troubleshooting via `cccode db`/`audit`). First-run behavior is inherited
(provider setup flow); CCcode adds no automatic migration or data
overwriting. `cccode models --free/--why` surfaces eligibility honestly.

## 14. End-to-end test results

In isolated container + temp HOME (built linux-x64 binary):
`--version` → `cccode v2.5.1`; `team list`/`audit verify` empty-states;
`db check` reports all paths; `migrate` copies legacy config+data, skips
`auth.json`, leaves originals untouched, second run copies 0 (idempotent).
Release staging script: checksums+provenance generated; `RELEASE_SIGN=1`
without key/minisign exits 1 (fail-closed). Update verification unit tests
5✓ (allowlist, downgrade, semver, checksum tamper). Upgrade/rollback
*lifecycle* (old→new binary swap) is exercised by package-manager paths
and the existing updater suites on the Windows host at their environmental
baseline (documented in Stabilization/Stage 5/6 records); a two-binary
swap test needs a published feed/package, which is correctly out of scope
pre-release.

## 15. Performance measurements

Clean-checkout install ≈3min (cold bun cache in container); single-target
CLI build ≈2–3min; artifact 276MB (linux-x64 binary; dominated by embedded
app archive + native deps, unchanged in kind from upstream's build);
`cccode db backup` of empty DBs is sub-second; audit chain verify
(500 records) 3.7ms (Stage 6). Startup/version/help from the built binary
are immediate (no measurable regression vs Stage 6 source-run CLI).

## 16. Artifact inspection

`packages/cli/dist/cli-linux-x64/` contains only `bin/cccode` +
`package.json` (+ staging outputs when generated). No source maps on
release channel builds (build script: sourcemap only for dev/local), no
research repos, no test credentials, no developer home paths. Forbidden-
string scan results in §6. Desktop artifacts were not rebuilt this stage
(inherited packaging; see §2/§8 for the signing gap).

## 17. Remaining blockers (release gate)

- **Critical:** none for internal staging. Public release additionally requires:
- **High:** production signing credentials + published verification key
  (minisign) and desktop code-signing/notarization setup (external).
- **High:** a real CCcode update feed endpoint + published packages
  (operator decision; updater already fail-closed without it).
- **Medium:** maintainer smoke tests on macOS hardware for darwin artifacts.
- **Medium:** legal review of MPL-2.0/CC-BY-SA inventory items and of the
  CCcode MIT grant wording (LICENSE assembled from upstream + CCcode notices).
- **Low:** cross-path build hash divergence (embedded absolute paths) —
  mitigated by path-stable CI workspaces; documented in §4.
- **External:** hosted CI confirmation (push authorization), then a manual
  staging run of `cccode-release.yml`.

## 18. Rollback instructions

Git: `cccode-stage-6` or detach at `cccode-baseline-2.5.1`. Runtime:
previous binaries remain valid (DBs are forward-only with backups; older
binaries refuse newer schemas rather than corrupting data — restore the
`.bak` if a downgrade is truly required). Update failures preserve the
existing installation (checksum/metadata failures abort before any swap).

## 19. Release-readiness verdict

**Partially release-ready — ready for manual approval to begin release
operations, not for public distribution yet.** Engineering gates that can
be completed in-repo are done: reproducible clean builds, checksummed and
provenanced artifacts, fail-closed update verification, license inventory
and notices, documentation, migration backups, and a publish-free release
workflow. The remaining blockers are external/operator actions (signing
credentials, desktop notarization, a real update feed, macOS smoke tests,
legal review of two license edges) — none require code changes to CCcode's
architecture. No public release, push, or upload occurred in this stage.

## 20. Commands used for verification (repeatable)

```sh
bun install --frozen-lockfile
bun run check
bun run brand-check
bun run lint:changed
# per-package (from each package dir): bun run test / bun run script/test.ts
cd packages/cli && OPENCODE_CHANNEL=latest OPENCODE_VERSION=2.5.1 OPENCODE_TARGET=linux-x64 bun run script/build.ts --single
bun script/release-artifacts.ts --dist packages/cli/dist/cli-linux-x64 --version 2.5.1 --channel stable
bun script/dependency-inventory.ts
```

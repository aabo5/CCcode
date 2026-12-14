#!/usr/bin/env bun
/**
 * Stage 7 release artifact staging: walks a build output directory,
 * writes SHA256SUMS.txt and provenance.json (SLSA-style fields), and
 * optionally signs artifacts with minisign when explicitly requested.
 *
 * Signing fails closed: with RELEASE_SIGN=1, a missing key file or a
 * missing minisign binary aborts with a nonzero exit — artifacts are
 * never fabricated as signed. Default (no RELEASE_SIGN) records
 * signing.status = "not-configured" (unsigned development staging).
 *
 * Usage:
 *   bun script/release-artifacts.ts --dist <dir> --version <v> --channel <stable|preview>
 * Env: GITHUB_SHA/SOURCE_COMMIT, SOURCE_DATE_EPOCH,
 *      RELEASE_SIGN=1, RELEASE_SIGNING_KEY_PATH=<minisign secret key>
 */
import { createHash } from "node:crypto"
import { readdirSync, statSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

const args = process.argv.slice(2)
const value = (flag: string) => {
  const index = args.indexOf(flag)
  return index === -1 ? undefined : args[index + 1]
}
const dist = value("--dist")
const version = value("--version")
const channel = value("--channel") ?? "stable"
if (!dist || !version) {
  console.error("usage: bun script/release-artifacts.ts --dist <dir> --version <v> [--channel stable|preview]")
  process.exit(2)
}

function walk(dir: string, base = dir): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full, base))
    else if (entry.isFile()) out.push(path.relative(base, full))
  }
  return out.sort()
}

const files = walk(dist).filter((f) => f !== "SHA256SUMS.txt" && f !== "provenance.json")
const artifacts = files.map((rel) => {
  const full = path.join(dist, rel)
  const bytes = readFileSync(full)
  return {
    path: rel.split(path.sep).join("/"),
    sha256: createHash("sha256").update(bytes).digest("hex"),
    bytes: bytes.length,
  }
})

const lines = artifacts.map((a) => `${a.sha256}  ${a.path}`)
writeFileSync(path.join(dist, "SHA256SUMS.txt"), lines.join("\n") + "\n")

const signRequested = process.env.RELEASE_SIGN === "1"
let signingStatus = "not-configured"
if (signRequested) {
  const keyPath = process.env.RELEASE_SIGNING_KEY_PATH
  const minisign = Bun.which("minisign")
  if (!keyPath || !exists(keyPath) || !minisign) {
    console.error(
      `RELEASE_SIGN=1 requires minisign (found: ${minisign ?? "missing"}) and RELEASE_SIGNING_KEY_PATH pointing at the secret key (found: ${keyPath ?? "unset"}). Refusing to mark artifacts signed.`,
    )
    process.exit(1)
  }
  for (const artifact of artifacts) {
    const target = path.join(dist, artifact.path)
    const proc = Bun.spawnSync([minisign, "-S", "-s", keyPath, "-x", `${target}.minisig`, "-m", target])
    if (proc.exitCode !== 0) {
      console.error(`signing failed for ${artifact.path}`)
      process.exit(1)
    }
  }
  signingStatus = "minisign"
}

function exists(p: string): boolean {
  try {
    return statSync(p).isFile()
  } catch {
    return false
  }
}

const commit =
  process.env.SOURCE_COMMIT ??
  process.env.GITHUB_SHA ??
  (() => {
    const proc = Bun.spawnSync(["git", "rev-parse", "HEAD"], { cwd: path.resolve(import.meta.dir, "..") })
    return proc.exitCode === 0 ? new TextDecoder().decode(proc.stdout).trim() : "unknown"
  })()

const epoch = process.env.SOURCE_DATE_EPOCH ? Number(process.env.SOURCE_DATE_EPOCH) : undefined
const provenance = {
  version,
  channel,
  sourceCommit: commit,
  upstreamBaseline: "OpenCode 2.5.1 (1bd6c99484c787138ee5055d111d6cd1f4b83e9e)",
  builtAt: epoch ? new Date(epoch * 1000).toISOString() : new Date().toISOString(),
  builder: process.env.GITHUB_WORKFLOW ?? "local release script (script/release-artifacts.ts)",
  toolchain: { bun: Bun.version, node: process.version },
  signing: { status: signingStatus },
  artifacts,
}
writeFileSync(path.join(dist, "provenance.json"), JSON.stringify(provenance, null, 2) + "\n")
console.log(`staged ${artifacts.length} artifact(s) for ${version} (${channel}); signing=${signingStatus}`)

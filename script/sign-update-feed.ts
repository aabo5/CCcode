#!/usr/bin/env bun
/**
 * Generates the CCcode update feed served from GitHub Pages (docs/):
 *   update/api/latest/cli/npm   release metadata + Ed25519 signature
 *   v2/install                  the curl installer (repo-root `install`)
 *   v2/install.sha256           SHA-256 sidecar for the installer
 *   v2/install.sha256.sig       Ed25519 signature over the sidecar hex
 *
 * The private key never lives in this repository: pass its path via
 * RELEASE_KEY_PATH (PEM Ed25519 private key, e.g. from
 * `openssl genpkey -algorithm ED25519`). Signing fails closed without a
 * readable key. Binaries verify these signatures against the embedded
 * RELEASE_PUBLIC_KEY_BASE64 (packages/cli/src/services/update-verify.ts);
 * rotate by generating a new pair, updating that constant, and
 * re-running this script.
 *
 * Usage: bun script/sign-update-feed.ts [--version 2.5.1] [--out docs]
 */
import { createHash, createPrivateKey, createPublicKey, sign, verify } from "node:crypto"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"

const args = process.argv.slice(2)
const value = (flag: string) => {
  const index = args.indexOf(flag)
  return index === -1 ? undefined : args[index + 1]
}
const root = path.resolve(import.meta.dir, "..")
const out = path.resolve(root, value("--out") ?? "docs")
const version =
  value("--version") ?? (await Bun.file(path.join(root, "packages/cli/package.json")).json()).version
const keyPath = process.env.RELEASE_KEY_PATH
if (!keyPath) {
  console.error("RELEASE_KEY_PATH is required (Ed25519 PEM private key). Refusing to generate an unsigned feed.")
  process.exit(1)
}
const privateKey = createPrivateKey(await readFile(keyPath))
if (privateKey.asymmetricKeyType !== "ed25519") {
  console.error(`RELEASE_KEY_PATH is not an Ed25519 private key (got ${privateKey.asymmetricKeyType})`)
  process.exit(1)
}
const publicKey = createPublicKey(privateKey)
const signed = (message: string) => {
  const signature = sign(null, Buffer.from(message, "utf8"), privateKey)
  if (!verify(null, Buffer.from(message, "utf8"), publicKey, signature))
    throw new Error(`self-verification failed for message: ${message}`)
  return signature.toString("base64")
}

const metadata = {
  version,
  metadata: { package: "cccode-cli", signature: signed(`cccode-cli@${version}`) },
}
await mkdir(path.join(out, "update/api/latest/cli"), { recursive: true })
await writeFile(path.join(out, "update/api/latest/cli/npm"), JSON.stringify(metadata, null, 2) + "\n")

const installer = (await readFile(path.join(root, "install"), "utf8")).replaceAll("\r\n", "\n")
const hex = createHash("sha256").update(installer, "utf8").digest("hex")
await mkdir(path.join(out, "v2"), { recursive: true })
await writeFile(path.join(out, "v2/install"), installer)
await writeFile(path.join(out, "v2/install.sha256"), `${hex}  install\n`)
await writeFile(path.join(out, "v2/install.sha256.sig"), `${signed(hex)}\n`)

console.log(`feed for cccode-cli@${version} written to ${out} (public key ${publicKey.export({ format: "der", type: "spki" }).toString("base64")})`)

/**
 * Release metadata and artifact verification for the CCcode updater
 * (Stage 7). The updater remains fail-closed without a configured feed;
 * when a feed IS configured, its metadata and curl-installer downloads
 * are verified here before anything is executed:
 *  - package name must be a CCcode distribution package (never the
 *    upstream `opencode` package, which would replace CCcode),
 *  - version must parse (same rules as updater-action) and must not be
 *    a downgrade from the running version,
 *  - curl installers must match the SHA-256 sidecar (`install.sha256`)
 *    published by the feed; a missing or mismatching sidecar aborts.
 *  - when an Ed25519 update public key is configured
 *    (`CCCODE_UPDATE_PUBLIC_KEY`, base64 SPKI DER), release metadata and
 *    the installer sidecar must additionally carry valid signatures;
 *    a checksum alone is not trusted when verification is configured,
 *    because an attacker who can rewrite the feed can rewrite both.
 *    The signed metadata message is `<package>@<version>` and the signed
 *    sidecar message is the lowercase SHA-256 hex digest; signatures are
 *    raw Ed25519 over those UTF-8 bytes, base64-encoded. Operators sign
 *    with any Ed25519 tool, e.g. `openssl pkeyutl -sign -rawin`.
 */
import { createHash, createPublicKey, timingSafeEqual, verify } from "node:crypto"
import { parseReleaseVersion } from "./updater-action"

export function parseVersionParts(input: string): [number, number, number] | undefined {
  const parsed = parseReleaseVersion(input)
  if (!parsed) return undefined
  const parts = parsed.core.split(".").map(Number)
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return undefined
  return [parts[0]!, parts[1]!, parts[2]!]
}

export function compareVersions(a: string, b: string): number | undefined {
  const left = parseReleaseVersion(a)
  const right = parseReleaseVersion(b)
  if (!left || !right) return undefined
  const lp = left.core.split(".").map(Number)
  const rp = right.core.split(".").map(Number)
  for (let i = 0; i < 3; i++) {
    const diff = (lp[i] ?? 0) - (rp[i] ?? 0)
    if (diff !== 0) return diff
  }
  if (left.prerelease.length === 0 && right.prerelease.length === 0) return 0
  if (left.prerelease.length === 0) return 1
  if (right.prerelease.length === 0) return -1
  const len = Math.max(left.prerelease.length, right.prerelease.length)
  for (let i = 0; i < len; i++) {
    const x = left.prerelease[i]
    const y = right.prerelease[i]
    if (x === undefined) return -1
    if (y === undefined) return 1
    if (x === y) continue
    const xn = /^\d+$/.test(x)
    const yn = /^\d+$/.test(y)
    if (xn && yn) return Number(x) - Number(y)
    if (xn) return -1
    if (yn) return 1
    return x < y ? -1 : 1
  }
  return 0
}

const ALLOWED_PACKAGE =
  /^(@cccode\/|cccode(-cli)?($|-(linux|windows|darwin)-(x64|arm64)(-(baseline|musl|baseline-musl))?$)|@opencode\/cli($|-))/

/**
 * Published CCcode release signing key (Ed25519, SPKI DER, base64). The
 * private half is held by the maintainers outside the repository and is
 * never committed. `CCCODE_UPDATE_PUBLIC_KEY` overrides this key (for
 * rotation/emergency response); setting it to an empty value disables
 * signature verification (tests and local builds only).
 */
export const RELEASE_PUBLIC_KEY_BASE64 = "MCowBQYDK2VwAyEA25f30eXlJykElwnv6khxx5mHdkjUaRv6xMsUPt1wHEE="

export interface ReleaseMetadataInput {
  readonly version: string
  readonly packageName: string
  readonly currentVersion: string
  /** Base64 raw Ed25519 signature over `${packageName}@${version}`. */
  readonly signature?: string
  /** Base64 SPKI DER Ed25519 public key. When set, `signature` is required and must verify. */
  readonly publicKey?: string
}

export function releaseSignatureMessage(packageName: string, version: string): string {
  return `${packageName}@${version}`
}

export function verifyEd25519Signature(message: string, signatureBase64: string, publicKeyBase64: string): boolean {
  try {
    const key = createPublicKey({ key: Buffer.from(publicKeyBase64, "base64"), format: "der", type: "spki" })
    return verify(null, Buffer.from(message, "utf8"), key, Buffer.from(signatureBase64.trim(), "base64"))
  } catch {
    return false
  }
}

export type ReleaseValidation = { ok: true } | { ok: false; reason: string }

export function validateReleaseMetadata(input: ReleaseMetadataInput): ReleaseValidation {
  if (!parseVersionParts(input.version))
    return { ok: false, reason: `release version is malformed: ${input.version}` }
  if (!ALLOWED_PACKAGE.test(input.packageName))
    return {
      ok: false,
      reason: `release package is not a CCcode distribution package: ${input.packageName}`,
    }
  const order = compareVersions(input.version, input.currentVersion)
  if (order !== undefined && order < 0)
    return {
      ok: false,
      reason: `release version ${input.version} is older than the running version ${input.currentVersion} (downgrade refused)`,
    }
  if (input.publicKey) {
    if (!input.signature)
      return { ok: false, reason: "release metadata carries no signature, but CCCODE_UPDATE_PUBLIC_KEY is configured" }
    if (!verifyEd25519Signature(releaseSignatureMessage(input.packageName, input.version), input.signature, input.publicKey))
      return { ok: false, reason: "release metadata signature does not verify against CCCODE_UPDATE_PUBLIC_KEY" }
  }
  return { ok: true }
}

export function sha256Hex(data: Uint8Array | string): string {
  return createHash("sha256").update(data).digest("hex")
}

export function verifyChecksum(data: Uint8Array | string, expectedHex: string): boolean {
  const actual = Buffer.from(sha256Hex(data), "hex")
  const expected = Buffer.from(expectedHex.trim().toLowerCase(), "hex")
  if (expected.length !== actual.length) return false
  return timingSafeEqual(actual, expected)
}

/** Extract the first SHA-256 hex token from a `sha256sum`-format sidecar. */
export function parseChecksumSidecar(text: string): string | undefined {
  return text.match(/[0-9a-fA-F]{64}/)?.[0].toLowerCase()
}

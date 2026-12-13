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
 */
import { createHash, timingSafeEqual } from "node:crypto"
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

const ALLOWED_PACKAGE = /^(@cccode\/|@opencode\/cli($|-))/ 

export interface ReleaseMetadataInput {
  readonly version: string
  readonly packageName: string
  readonly currentVersion: string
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

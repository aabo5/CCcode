import { describe, expect, test } from "bun:test"
import {
  compareVersions,
  parseChecksumSidecar,
  sha256Hex,
  validateReleaseMetadata,
  verifyChecksum,
} from "../src/services/update-verify"

describe("release metadata validation", () => {
  test("accepts newer CCcode packages", () => {
    expect(validateReleaseMetadata({ version: "2.6.0", packageName: "@cccode/cli", currentVersion: "2.5.1" }).ok).toBe(true)
    expect(validateReleaseMetadata({ version: "2.5.2", packageName: "@opencode/cli-linux-x64", currentVersion: "2.5.1" }).ok).toBe(
      true,
    )
    expect(validateReleaseMetadata({ version: "2.5.1", packageName: "@cccode/cli", currentVersion: "2.5.1" }).ok).toBe(true)
  })

  test("rejects the upstream opencode package and unknown packages", () => {
    expect(validateReleaseMetadata({ version: "9.9.9", packageName: "opencode", currentVersion: "2.5.1" }).ok).toBe(false)
    expect(validateReleaseMetadata({ version: "9.9.9", packageName: "evil/pkg", currentVersion: "2.5.1" }).ok).toBe(false)
    expect(validateReleaseMetadata({ version: "9.9.9", packageName: "@opencode-ai/cli", currentVersion: "2.5.1" }).ok).toBe(
      false,
    )
  })

  test("rejects malformed versions and downgrades", () => {
    expect(validateReleaseMetadata({ version: "not-a-version", packageName: "@cccode/cli", currentVersion: "2.5.1" }).ok).toBe(
      false,
    )
    const downgrade = validateReleaseMetadata({ version: "2.5.0", packageName: "@cccode/cli", currentVersion: "2.5.1" })
    expect(downgrade.ok).toBe(false)
    if (!downgrade.ok) expect(downgrade.reason).toContain("downgrade")
  })

  test("version comparison follows semver prerelease rules", () => {
    expect(compareVersions("2.5.1", "2.5.1")).toBe(0)
    expect(compareVersions("2.6.0", "2.5.9")).toBeGreaterThan(0)
    expect(compareVersions("2.5.1-beta.1", "2.5.1")).toBeLessThan(0)
    expect(compareVersions("2.5.1", "2.5.1-beta.1")).toBeGreaterThan(0)
    expect(compareVersions("bogus", "2.5.1")).toBeUndefined()
  })
})

describe("checksum verification", () => {
  test("matches sha256sum-format sidecars and rejects tampering", () => {
    const data = new TextEncoder().encode("installer-bytes")
    const hex = sha256Hex(data)
    expect(verifyChecksum(data, hex)).toBe(true)
    expect(verifyChecksum(new TextEncoder().encode("tampered"), hex)).toBe(false)
    expect(parseChecksumSidecar(`${hex}  install\n`)).toBe(hex)
    expect(parseChecksumSidecar("no checksum here")).toBeUndefined()
  })
})

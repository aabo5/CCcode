import { describe, expect, test } from "bun:test"
import { generateKeyPairSync, sign } from "node:crypto"
import {
  compareVersions,
  parseChecksumSidecar,
  releaseSignatureMessage,
  sha256Hex,
  validateReleaseMetadata,
  verifyChecksum,
  verifyEd25519Signature,
} from "../src/services/update-verify"

describe("release metadata validation", () => {
  test("accepts newer CCcode packages", () => {
    expect(validateReleaseMetadata({ version: "2.6.0", packageName: "cccode-cli", currentVersion: "2.5.1" }).ok).toBe(true)
    expect(validateReleaseMetadata({ version: "2.6.0", packageName: "cccode", currentVersion: "2.5.1" }).ok).toBe(true)
    expect(validateReleaseMetadata({ version: "2.6.0", packageName: "cccode-windows-x64", currentVersion: "2.5.1" }).ok).toBe(true)
    expect(validateReleaseMetadata({ version: "2.6.0", packageName: "cccode-linux-x64", currentVersion: "2.5.1" }).ok).toBe(true)
    expect(validateReleaseMetadata({ version: "2.6.0", packageName: "@cccode/cli", currentVersion: "2.5.1" }).ok).toBe(true)
    expect(validateReleaseMetadata({ version: "2.5.2", packageName: "@opencode/cli-linux-x64", currentVersion: "2.5.1" }).ok).toBe(
      true,
    )
    expect(validateReleaseMetadata({ version: "2.5.1", packageName: "@cccode/cli", currentVersion: "2.5.1" }).ok).toBe(true)
  })

  test("rejects the upstream opencode package and unknown packages", () => {
    expect(validateReleaseMetadata({ version: "9.9.9", packageName: "opencode", currentVersion: "2.5.1" }).ok).toBe(false)
    expect(validateReleaseMetadata({ version: "9.9.9", packageName: "cccode-evil", currentVersion: "2.5.1" }).ok).toBe(false)
    expect(validateReleaseMetadata({ version: "9.9.9", packageName: "cccode-cli-evil", currentVersion: "2.5.1" }).ok).toBe(false)
    expect(validateReleaseMetadata({ version: "9.9.9", packageName: "cccode-linux-x64-evil", currentVersion: "2.5.1" }).ok).toBe(false)
    expect(validateReleaseMetadata({ version: "9.9.9", packageName: "opencode-windows-x64", currentVersion: "2.5.1" }).ok).toBe(false)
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

describe("release signature verification", () => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519")
  const publicKeyBase64 = publicKey.export({ format: "der", type: "spki" }).toString("base64")
  const signMessage = (message: string) => sign(null, Buffer.from(message, "utf8"), privateKey).toString("base64")

  test("accepts metadata signed by the configured key", () => {
    const signature = signMessage(releaseSignatureMessage("cccode", "2.6.0"))
    expect(
      validateReleaseMetadata({ version: "2.6.0", packageName: "cccode", currentVersion: "2.5.1", signature, publicKey: publicKeyBase64 }).ok,
    ).toBe(true)
    expect(verifyEd25519Signature("deadbeef", signMessage("deadbeef"), publicKeyBase64)).toBe(true)
  })

  test("rejects tampered, missing, or wrong-key signatures when a key is configured", () => {
    const signature = signMessage(releaseSignatureMessage("cccode", "2.6.0"))
    // Tampered version: signature was made for 2.6.0, metadata claims 2.6.1.
    expect(
      validateReleaseMetadata({ version: "2.6.1", packageName: "cccode", currentVersion: "2.5.1", signature, publicKey: publicKeyBase64 }).ok,
    ).toBe(false)
    expect(
      validateReleaseMetadata({ version: "2.6.0", packageName: "cccode", currentVersion: "2.5.1", publicKey: publicKeyBase64 }).ok,
    ).toBe(false)
    const other = generateKeyPairSync("ed25519")
    const wrong = sign(null, Buffer.from(releaseSignatureMessage("cccode", "2.6.0")), other.privateKey).toString("base64")
    expect(verifyEd25519Signature(releaseSignatureMessage("cccode", "2.6.0"), wrong, publicKeyBase64)).toBe(false)
    expect(verifyEd25519Signature("x", "not-base64!!", publicKeyBase64)).toBe(false)
    expect(verifyEd25519Signature("x", signature, "not-a-key")).toBe(false)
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

import { describe, expect, test } from "bun:test"
import path from "node:path"
import {
  allConfigNames,
  binary,
  configDir,
  databaseFilename,
  defaultConfigName,
  envValue,
  legacySibling,
  legacySlug,
  name,
  slug,
  updateFeedURL,
  userAgent,
} from "../src/index.js"

describe("brand identity", () => {
  test("product boundary names", () => {
    expect(name).toBe("CCcode")
    expect(slug).toBe("cccode")
    expect(binary).toBe("cccode")
    expect(legacySlug).toBe("opencode")
  })

  test("config names prefer CCcode in load order and default to cccode.jsonc", () => {
    expect(allConfigNames).toEqual(["opencode.json", "opencode.jsonc", "cccode.json", "cccode.jsonc"])
    expect(defaultConfigName).toBe("cccode.jsonc")
  })
})

describe("env precedence", () => {
  test("CCCODE_ wins over OPENCODE_", () => {
    expect(envValue({ CCCODE_FOO: "new", OPENCODE_FOO: "old" }, "FOO")).toBe("new")
    expect(envValue({ OPENCODE_FOO: "old" }, "FOO")).toBe("old")
    expect(envValue({}, "FOO")).toBeUndefined()
  })

  test("config dir reads CCCODE_CONFIG_DIR first", () => {
    expect(configDir({ CCCODE_CONFIG_DIR: "/a", OPENCODE_CONFIG_DIR: "/b" })).toBe("/a")
    expect(configDir({ OPENCODE_CONFIG_DIR: "/b" })).toBe("/b")
    expect(configDir({})).toBeUndefined()
  })

  test("database filename: channel, override, and disable flag", () => {
    expect(databaseFilename("dev", {})).toBe("cccode.db")
    expect(databaseFilename("latest", {})).toBe("cccode.db")
    expect(databaseFilename("feature-x", {})).toBe("cccode-feature-x.db")
    expect(databaseFilename("feature-x", { CCCODE_DISABLE_CHANNEL_DB: "1" })).toBe("cccode.db")
    expect(databaseFilename("feature-x", { OPENCODE_DISABLE_CHANNEL_DB: "true" })).toBe("cccode.db")
    expect(databaseFilename("dev", { CCCODE_DB: ":memory:" })).toBe(":memory:")
    expect(databaseFilename("dev", { OPENCODE_DB: "legacy-name.db" })).toBe("legacy-name.db")
    expect(databaseFilename("dev", { CCCODE_DB: "new.db", OPENCODE_DB: "old.db" })).toBe("new.db")
  })

  test("update feed defaults to the CCcode Pages feed, env overrides, empty disables", () => {
    expect(updateFeedURL({})).toBe("https://aabo5.github.io/CCcode")
    expect(updateFeedURL({ CCCODE_UPDATE_URL: "https://updates.example.com/" })).toBe("https://updates.example.com")
    expect(updateFeedURL({ OPENCODE_UPDATE_URL: "https://legacy.example.com" })).toBe("https://legacy.example.com")
    expect(
      updateFeedURL({ CCCODE_UPDATE_URL: "https://new.example.com", OPENCODE_UPDATE_URL: "https://old.example.com" }),
    ).toBe("https://new.example.com")
    expect(updateFeedURL({ CCCODE_UPDATE_URL: "" })).toBeUndefined()
  })
})

describe("paths & user agent", () => {
  test("legacy sibling swaps only the cccode segment", () => {
    expect(legacySibling(path.join("home", ".config", "cccode"))).toBe(path.join("home", ".config", "opencode"))
    expect(legacySibling(path.join("home", ".config", "custom"))).toBeUndefined()
    expect(legacySibling(path.join("home", ".local", "share", "cccode", "nested"))).toBeUndefined()
  })

  test("user agent uses the slug", () => {
    // The wire identity stays the protocol slug: provider gateways key free-tier eligibility on it.
    expect(userAgent("dev", "1.2.3", "cccode")).toBe("opencode/dev/1.2.3/cccode")
  })
})

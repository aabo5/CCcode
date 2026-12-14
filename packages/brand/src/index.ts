export * as Brand from "./index.js"

import path from "path"

/**
 * Single source of CCcode product identity. Stage 1 rebrands only the
 * product boundary (binary, paths, titles, updater); internal
 * `@opencode/*` package names and protocol identifiers are unchanged.
 * Legacy `OPENCODE_*` spellings remain accepted as read-only fallbacks so
 * existing installations keep working; new installs write CCcode paths.
 */

export const name = "CCcode"
export const slug = "cccode"
export const binary = "cccode"
export const legacySlug = "opencode"
export const envPrefix = "CCCODE_"
export const legacyEnvPrefix = "OPENCODE_"

/** Config filenames in load order (later entries win): legacy first, CCcode last. */
export const legacyConfigNames = ["opencode.json", "opencode.jsonc"] as const
export const configNames = ["cccode.json", "cccode.jsonc"] as const
export const allConfigNames = [...legacyConfigNames, ...configNames] as const
/** File created when no config exists yet. */
export const defaultConfigName = "cccode.jsonc"

/** Project-local config directory; `.opencode` remains a legacy fallback. */
export const projectConfigDirectory = ".cccode"
export const legacyProjectConfigDirectory = ".opencode"

export type Env = Readonly<Record<string, string | undefined>>

/** `CCCODE_<suffix>` first, then the legacy `OPENCODE_<suffix>`. */
export function envValue(env: Env, suffix: string): string | undefined {
  return env[`${envPrefix}${suffix}`] ?? env[`${legacyEnvPrefix}${suffix}`]
}

export function configDir(env: Env = process.env): string | undefined {
  return envValue(env, "CONFIG_DIR")
}

const channelDatabases = ["latest", "dev", "beta", "next", "prod"]

export function databaseFilename(channel: string, env: Env = process.env): string {
  const override = envValue(env, "DB")
  if (override !== undefined) return override
  const disabled = envValue(env, "DISABLE_CHANNEL_DB")
  if (channelDatabases.includes(channel) || disabled === "1" || disabled === "true") return `${slug}.db`
  return `${slug}-${channel.replace(/[^a-zA-Z0-9._-]/g, "-")}.db`
}

/**
 * Default CCcode update feed (GitHub Pages from this repository's docs/):
 * release metadata, the curl installer, and their Ed25519 signatures.
 * The updater must never fetch or install upstream OpenCode artifacts.
 */
export const defaultUpdateFeedURL = "https://aabo5.github.io/CCcode"

/**
 * CCcode update feed base URL (no trailing slash). `CCCODE_UPDATE_URL`
 * (or legacy `OPENCODE_UPDATE_URL`) overrides the default; setting it to
 * an empty value disables update checks entirely (fail closed).
 */
export function updateFeedURL(env: Env = process.env): string | undefined {
  const value = envValue(env, "UPDATE_URL")
  if (value === undefined) return defaultUpdateFeedURL
  const trimmed = value.replace(/\/+$/, "")
  return trimmed.length ? trimmed : undefined
}

/**
 * Outbound HTTP client identity. This stays the protocol identity (`opencode/...`) rather than the
 * CCcode product slug: provider gateways key free-tier eligibility and quotas on it (Zen rejects
 * non-OpenCode user agents with a free-usage-limit error even for signed-in accounts), the same way
 * the protocol username remains `opencode`. Product branding lives in the app name, paths, and UI.
 */
export function userAgent(channel: string, version: string, appName: string): string {
  return `${legacySlug}/${channel}/${version}/${appName}`
}

/**
 * Legacy sibling of a CCcode global path: `…/cccode` → `…/opencode`.
 * Returns undefined when the path is not rooted at the CCcode slug
 * (for example a custom `CCCODE_CONFIG_DIR`), where no legacy default exists.
 */
export function legacySibling(directory: string): string | undefined {
  if (path.basename(directory) !== slug) return undefined
  return path.join(path.dirname(directory), legacySlug)
}

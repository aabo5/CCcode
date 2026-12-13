import { Config } from "effect"

// Every environment variable the CLI reads, in one place. Consumers yield
// these instead of touching process.env so the full surface stays visible,
// typed, and redacted where secret.

// The opencode server password: sent by clients connecting to an explicit
// --server, and adopted by a manually run or standalone server. The legacy
// name is still honored.
export const password = Config.Redacted("OPENCODE_PASSWORD").pipe(
  Config.orElse(() => Config.Redacted("OPENCODE_SERVER_PASSWORD")),
  Config.withDefault(undefined),
)

export function session() {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] =>
        entry[1] !== undefined &&
        entry[0] !== "OPENCODE_PASSWORD" &&
        entry[0] !== "OPENCODE_SERVER_PASSWORD" &&
        entry[0] !== "CCCODE_PASSWORD",
    ),
  )
}

/**
 * CCCODE_* takes precedence over the legacy OPENCODE_* spellings. Existing
 * readers throughout the codebase still read OPENCODE_* names, so mirror
 * every CCCODE_* variable into its legacy counterpart once at startup.
 * Unset counterparts are left alone; an explicitly set CCCODE_* wins.
 */
export function applyBrandEnvAliases(env: NodeJS.ProcessEnv = process.env) {
  for (const key of Object.keys(env)) {
    if (!key.startsWith("CCCODE_")) continue
    const value = env[key]
    if (value === undefined) continue
    env[`OPENCODE_${key.slice("CCCODE_".length)}`] = value
  }
}

export * as Env from "./env"

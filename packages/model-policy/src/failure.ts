export * as ModelPolicyFailure from "./failure.js"

/**
 * Failure classification for fallback decisions. Input is a structural view
 * of an AIError reason: callers in core map `AIError.reason` fields here so
 * this package stays free of engine types. `fallbackEligible` means the
 * failure is attributable to the serving provider/model and happened before
 * any response output existed (the runner only applies it pre-output).
 */

export type FailureClass =
  | "rate_limit"
  | "quota"
  | "authentication"
  | "model_not_found"
  | "provider_unavailable"
  | "timeout"
  | "network"
  | "network_unreachable"
  | "certificate"
  | "content_policy"
  | "invalid_request"
  | "context_overflow"
  | "payload_too_large"
  | "media_limit"
  | "permanent"
  | "unknown"

export interface FailureInfo {
  readonly tag: string
  readonly status?: number
  readonly code?: string
  readonly message?: string
  readonly retryAfterMs?: number
}

export interface FailureVerdict {
  readonly kind: FailureClass
  readonly fallbackEligible: boolean
  readonly scope: "model" | "provider" | "none"
  readonly cooldownMs: number
  readonly reason: string
}

const UNREACHABLE_CODES = new Set(["ENOTFOUND", "EAI_AGAIN", "ENETUNREACH", "EHOSTUNREACH", "ENETDOWN"])

const CERTIFICATE_FAILURE =
  /(?:ERR_CERT_|ERR_TLS_CERT_|DEPTH_ZERO_SELF_SIGNED_CERT|SELF_SIGNED_CERT_IN_CHAIN|UNABLE_TO_VERIFY_LEAF_SIGNATURE|UNABLE_TO_GET_ISSUER_CERT|CERT_HAS_EXPIRED|CERT_NOT_YET_VALID|CERT_SIGNATURE_FAILURE|CERT_REVOKED|HOSTNAME_MISMATCH|UNKNOWN_CA|certificate verify failed|self[ -]signed certificate)/i

const capped = (ms: number | undefined, fallback: number, max = 15 * 60_000) =>
  Math.min(Math.max(ms ?? fallback, 0), max)

export function classifyFailure(input: FailureInfo): FailureVerdict {
  const status = input.status
  const code = (input.code ?? "").toLowerCase()
  const modelish = code.includes("model") && (code.includes("not_found") || code.includes("notfound") || code.includes("unknown") || code.includes("unavailable"))
  switch (input.tag) {
    case "RateLimit":
      return { kind: "rate_limit", fallbackEligible: true, scope: "model", cooldownMs: capped(input.retryAfterMs, 30_000), reason: "provider rate limit" }
    case "QuotaExceeded":
      return { kind: "quota", fallbackEligible: true, scope: "provider", cooldownMs: capped(input.retryAfterMs, 5 * 60_000), reason: "provider quota or credits exhausted" }
    case "Authentication":
      return { kind: "authentication", fallbackEligible: true, scope: "provider", cooldownMs: capped(input.retryAfterMs, 60_000), reason: "provider authentication failed" }
    case "Timeout":
      return { kind: "timeout", fallbackEligible: true, scope: "model", cooldownMs: capped(input.retryAfterMs, 30_000), reason: "provider request timed out" }
    case "ContextOverflow":
      return { kind: "context_overflow", fallbackEligible: false, scope: "none", cooldownMs: 0, reason: "context overflow is handled by compaction, not model switching" }
    case "PayloadTooLarge":
      return { kind: "payload_too_large", fallbackEligible: false, scope: "none", cooldownMs: 0, reason: "payload limit is handled by media recovery, not model switching" }
    case "MediaLimit":
      return { kind: "media_limit", fallbackEligible: false, scope: "none", cooldownMs: 0, reason: "media limit is handled by media recovery, not model switching" }
    case "ContentFilter":
      return { kind: "content_policy", fallbackEligible: false, scope: "none", cooldownMs: 0, reason: "content policy rejection is not a provider failure" }
    case "InvalidRequest":
      return status === 404 || modelish
        ? { kind: "model_not_found", fallbackEligible: true, scope: "model", cooldownMs: 10 * 60_000, reason: "provider reports the model is unavailable" }
        : { kind: "invalid_request", fallbackEligible: false, scope: "none", cooldownMs: 0, reason: "request was rejected as invalid" }
    case "Provider": {
      if (status === 401 || status === 403)
        return { kind: "authentication", fallbackEligible: true, scope: "provider", cooldownMs: 60_000, reason: `provider authentication failed (HTTP ${status})` }
      if (status === 404 || modelish)
        return { kind: "model_not_found", fallbackEligible: true, scope: "model", cooldownMs: 10 * 60_000, reason: "provider reports the model is unavailable" }
      if (status === 429)
        return { kind: "rate_limit", fallbackEligible: true, scope: "model", cooldownMs: capped(input.retryAfterMs, 30_000), reason: "provider rate limit" }
      if (status !== undefined && status >= 500)
        return { kind: "provider_unavailable", fallbackEligible: true, scope: "model", cooldownMs: capped(input.retryAfterMs, 30_000), reason: `provider server error (HTTP ${status})` }
      return { kind: "provider_unavailable", fallbackEligible: true, scope: "model", cooldownMs: capped(input.retryAfterMs, 30_000), reason: "provider failure before output" }
    }
    case "Network": {
      if (CERTIFICATE_FAILURE.test(`${input.code ?? ""} ${input.message ?? ""}`))
        return { kind: "certificate", fallbackEligible: false, scope: "none", cooldownMs: 0, reason: "certificate validation failure is permanent until trust changes" }
      if (input.code !== undefined && UNREACHABLE_CODES.has(input.code))
        return { kind: "network_unreachable", fallbackEligible: false, scope: "none", cooldownMs: 0, reason: "no network path to the provider; switching models cannot help" }
      return { kind: "network", fallbackEligible: true, scope: "model", cooldownMs: 30_000, reason: "connection to the provider failed" }
    }
    default:
      return { kind: "permanent", fallbackEligible: false, scope: "none", cooldownMs: 0, reason: `failure (${input.tag}) is not fallback-eligible` }
  }
}

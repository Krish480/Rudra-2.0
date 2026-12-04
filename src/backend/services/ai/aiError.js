/**
 * Server-Side Structured AI Provider Error & Classification Helper
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] AIProviderError must only be accessed on the server side.");
}

export class AIProviderError extends Error {
  constructor({
    provider = "unknown",
    code = "UPSTREAM_ERROR",
    status = 502,
    retryable = false,
    fallbackEligible = false,
    cause = null,
    message,
  }) {
    super(message || `AI provider error [${provider}:${code}]`);
    this.name = "AIProviderError";
    this.provider = provider;
    this.code = code;
    this.status = status;
    this.retryable = retryable;
    this.fallbackEligible = fallbackEligible;
    this.cause = cause;
  }
}

/**
 * Classifies HTTP errors from OpenRouter or Google Gemini into structured AIProviderError instances.
 */
export function classifyAIHttpError({ provider, status, detailText = "", cause = null }) {
  const detail = String(detailText || "").trim();
  const lower = detail.toLowerCase();
  const providerLabel = provider === "gemini" ? "Google Gemini" : "OpenRouter";

  // Check quota/credit exhaustion before generic rate limits
  if (
    status === 402 ||
    (status === 429 &&
      /quota|billing|credit|insufficient|exceeded your current quota|limit:\s*0/i.test(detail))
  ) {
    return new AIProviderError({
      provider,
      code: "QUOTA_EXCEEDED",
      status: status === 402 ? 402 : 429,
      retryable: false,
      fallbackEligible: true,
      cause,
      message: `${providerLabel} token quota or credits exceeded.`,
    });
  }

  if (status === 429 || lower.includes("rate limit") || lower.includes("too many requests")) {
    return new AIProviderError({
      provider,
      code: "RATE_LIMITED",
      status: 429,
      retryable: true,
      fallbackEligible: true,
      cause,
      message: `${providerLabel} rate limit reached. Retrying or falling back shortly.`,
    });
  }

  if (
    status === 401 ||
    status === 403 ||
    (status === 400 && /api[_ ]?key|invalid.*key|unauthorized|permission|unauthenticated/i.test(detail))
  ) {
    return new AIProviderError({
      provider,
      code: "INVALID_API_KEY",
      status: status || 401,
      retryable: false,
      fallbackEligible: false,
      cause,
      message: `${providerLabel} API key is invalid or unauthorized.`,
    });
  }

  if (status === 404 || status === 503 || status === 502) {
    return new AIProviderError({
      provider,
      code: "MODEL_UNAVAILABLE",
      status: status || 503,
      retryable: true,
      fallbackEligible: true,
      cause,
      message: `${providerLabel} model is currently unavailable (Status ${status || 503}).`,
    });
  }

  return new AIProviderError({
    provider,
    code: "UPSTREAM_ERROR",
    status: status || 502,
    retryable: status >= 500,
    fallbackEligible: status >= 500,
    cause,
    message: detail
      ? `${providerLabel} request failed (${status || "error"}): ${detail.slice(0, 160)}`
      : `${providerLabel} request failed.`,
  });
}

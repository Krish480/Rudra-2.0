/**
 * Server-Side Structured Internal TTS Error Representation
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
    throw new Error("[Config Error] TTSError must only be accessed on the server side.");
}

/**
 * TTSError represents a structured internal TTS error across all providers.
 */
export class TTSError extends Error {
    constructor({
        provider = "unknown",
        code = "unknown",
        status = null,
        retryable = false,
        fallbackEligible = false,
        cause = null,
        message
    }) {
        super(message || `TTS generation error [${provider}:${code}]`);
        this.name = "TTSError";
        this.provider = provider;
        this.code = code;
        this.status = status;
        this.retryable = retryable;
        this.fallbackEligible = fallbackEligible;
        this.cause = cause;
    }
}

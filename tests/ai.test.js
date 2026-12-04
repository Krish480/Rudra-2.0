import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getAiModelConfig, validateAiModel } from "@backend/config/allowlists";
import { AIProviderError, classifyAIHttpError } from "@backend/services/ai/aiError";
import { getKokoroHealth } from "@backend/services/tts/providers/kokoroProvider";

describe("AI model allowlist & routing config", () => {
  it("accepts Gemini 2.5 and OpenRouter free allowlisted models", () => {
    for (const id of [
      "gemini-2.5-flash",
      "gemini-2.5-pro",
      "openrouter/free",
      "meta-llama/llama-3.3-70b-instruct:free",
      "google/gemma-3-27b-it:free",
      "mistralai/mistral-small-3.1-24b-instruct:free",
    ]) {
      const check = validateAiModel(id);
      assert.equal(check.valid, true);
      assert.equal(check.model, id);
    }

    assert.equal(validateAiModel("gpt-unknown").valid, false);
    assert.equal(getAiModelConfig("gemini-2.5-flash").provider, "gemini");
    assert.equal(getAiModelConfig("gemini-2.5-flash").webSearch, true);
    assert.equal(getAiModelConfig("openrouter/free").provider, "openrouter");
  });

  it("classifies quota, rate limit, auth, and unavailable HTTP errors into AIProviderError", () => {
    const quota = classifyAIHttpError({
      provider: "gemini",
      status: 429,
      detailText: "You exceeded your current quota, please check your plan and billing details.",
    });
    assert.equal(quota instanceof AIProviderError, true);
    assert.equal(quota.code, "QUOTA_EXCEEDED");
    assert.equal(quota.fallbackEligible, true);

    const rate = classifyAIHttpError({
      provider: "openrouter",
      status: 429,
      detailText: "Rate limit exceeded: free-models-per-min",
    });
    assert.equal(rate.code, "RATE_LIMITED");
    assert.equal(rate.fallbackEligible, true);

    const invalidKey = classifyAIHttpError({
      provider: "gemini",
      status: 400,
      detailText: "API key not valid. Please pass a valid API key.",
    });
    assert.equal(invalidKey.code, "INVALID_API_KEY");
    assert.equal(invalidKey.fallbackEligible, false);

    const unavailable = classifyAIHttpError({
      provider: "openrouter",
      status: 503,
      detailText: "Service unavailable",
    });
    assert.equal(unavailable.code, "MODEL_UNAVAILABLE");
    assert.equal(unavailable.fallbackEligible, true);
  });

  it("reports kokoro-js package resolution via getKokoroHealth", () => {
    const health = getKokoroHealth();
    assert.equal(health.configured, true);
    assert.equal(health.status, "ok");
  });
});

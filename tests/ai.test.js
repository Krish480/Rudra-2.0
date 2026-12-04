import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getAiModelConfig, validateAiModel } from "@backend/config/allowlists";
import { AIProviderError, classifyAIHttpError } from "@backend/services/ai/aiError";
import { selectBestGeminiModel } from "@backend/services/ai/geminiClient";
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
    assert.equal(validateAiModel("gemini-flash").model, "gemini-2.5-flash");
    assert.equal(validateAiModel("gemini-pro").model, "gemini-2.5-pro");
    assert.equal(getAiModelConfig("gemini-2.5-flash").provider, "gemini");
    assert.equal(getAiModelConfig("gemini-2.5-flash").webSearch, true);
    assert.equal(getAiModelConfig("openrouter/free").provider, "openrouter");
  });

  it("prefers free-tier stable GA Gemini models ahead of preview/exp variants while skipping specialized models", () => {
    const sampleModels = [
      { name: "models/gemini-2.0-flash", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-2.0-flash-lite", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-2.5-flash-tts", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-2.5-flash-image", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-3-flash-preview", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-2.5-pro", supportedGenerationMethods: ["generateContent"] },
      { name: "models/gemini-3.1-pro-preview", supportedGenerationMethods: ["generateContent"] },
      {
        name: "models/gemini-9-flash",
        description: "Deprecated model",
        supportedGenerationMethods: ["generateContent"],
      },
    ];

    assert.equal(selectBestGeminiModel(sampleModels, "flash"), "gemini-2.5-flash");
    assert.equal(selectBestGeminiModel(sampleModels, "pro"), "gemini-2.5-pro");

    // Falls back to preview if no stable GA model exists
    const previewOnly = [
      { name: "models/gemini-3-flash-preview", supportedGenerationMethods: ["generateContent"] },
    ];
    assert.equal(selectBestGeminiModel(previewOnly, "flash"), "gemini-3-flash-preview");

    const liteOnly = [
      { name: "models/gemini-2.5-flash-lite", supportedGenerationMethods: ["generateContent"] },
    ];
    assert.equal(selectBestGeminiModel(liteOnly, "flash"), "gemini-2.5-flash-lite");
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

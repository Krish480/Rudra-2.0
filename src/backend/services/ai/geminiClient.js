/**
 * Direct Google Gemini REST Client (Standard & SSE Streaming) with Dynamic Model Resolution,
 * Free-Tier-Safe Ranking, Grounding Fallback, Pro->Flash Step-Down, and Live Google Search.
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] Gemini client must only be accessed on the server side.");
}

import config, { isGeminiConfigured } from "@backend/config/env";
import { AIProviderError, classifyAIHttpError } from "@backend/services/ai/aiError";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const MODEL_CACHE_TTL_MS = 10 * 60 * 1000;

const DEFAULT_FALLBACK_MODELS = {
  flash: "gemini-2.5-flash",
  pro: "gemini-2.5-pro",
};

const EXCLUDED_MODEL_SUBSTRINGS = [
  "-tts",
  "-image",
  "-audio",
  "-robotics",
  "-computer-use",
  "-customtools",
  "-vision",
  "embedding",
  "aqa",
  "imagen",
  "veo",
  "gemini-1.0",
  "gemini-pro-vision",
];

// Explicit free-tier preference order for stable GA models
const STABLE_FLASH_PRIORITY = [
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-2.0-flash-001",
  "gemini-2.0-flash-lite",
];

const STABLE_PRO_PRIORITY = [
  "gemini-2.5-pro",
  "gemini-1.5-pro",
];

function getModelCacheStore() {
  if (!globalThis.__rudraGeminiModelCache) {
    globalThis.__rudraGeminiModelCache = {
      expiresAt: 0,
      apiKey: "",
      models: null,
    };
  }
  return globalThis.__rudraGeminiModelCache;
}

export function invalidateGeminiModelCache() {
  const store = getModelCacheStore();
  store.expiresAt = 0;
  store.models = null;
}

function getTierFromModelOrTier(modelOrTier) {
  const lower = String(modelOrTier || "").toLowerCase();
  if (lower.includes("pro")) return "pro";
  return "flash";
}

function extractGeminiVersionScore(id) {
  const match = id.match(/gemini-(\d+(?:\.\d+)?)/i);
  if (!match) return 0;
  return Number.parseFloat(match[1]) || 0;
}

/**
 * Selects the best free-tier-safe, non-deprecated Google Gemini model ID for a given tier
 * (`"flash"` | `"pro"`) from `/v1beta/models`.
 *
 * Ranking rules:
 * - Always prefers stable GA models with free-tier quota (`gemini-2.5-flash`, `gemini-2.0-flash`,
 *   `gemini-2.0-flash-lite` / `gemini-2.5-pro`) ahead of `-preview` or `-exp` models (which often have `limit: 0`).
 * - Excludes `-tts`, `-image`, `-audio`, `-vision`, `embedding`, etc.
 * - For `flash` tier, prefers standard flash models over `-lite` if both are stable GA unless ranked explicitly.
 */
export function selectBestGeminiModel(rawModels, tier = "flash") {
  const normalizedTier = tier === "pro" ? "pro" : "flash";
  const priorityList = normalizedTier === "pro" ? STABLE_PRO_PRIORITY : STABLE_FLASH_PRIORITY;

  const eligible = (Array.isArray(rawModels) ? rawModels : [])
    .filter((entry) => {
      const methods = entry?.supportedGenerationMethods;
      if (!Array.isArray(methods) || !methods.includes("generateContent")) {
        return false;
      }

      const id = String(entry?.name || "").replace(/^models\//, "").toLowerCase();
      if (!id.startsWith("gemini-")) return false;
      if (EXCLUDED_MODEL_SUBSTRINGS.some((bad) => id.includes(bad))) return false;

      const desc = `${entry?.displayName || ""} ${entry?.description || ""}`.toLowerCase();
      if (desc.includes("deprecated") || desc.includes("discontinued") || desc.includes("legacy model")) {
        return false;
      }

      if (normalizedTier === "pro") {
        return id.includes("-pro");
      }
      return id.includes("-flash");
    })
    .map((entry) => {
      const id = String(entry.name).replace(/^models\//, "");
      const lower = id.toLowerCase();
      const version = extractGeminiVersionScore(lower);
      const isLite = lower.includes("-lite") || lower.includes("-8b");
      const isPreview = lower.includes("preview") || lower.includes("-exp");
      const isLatestAlias = lower.endsWith("-latest");
      const explicitIdx = priorityList.indexOf(lower);

      return {
        id,
        version,
        isLite,
        isPreview,
        isLatestAlias,
        explicitIdx,
      };
    });

  if (eligible.length === 0) {
    return null;
  }

  eligible.sort((a, b) => {
    // 1. Always prefer stable GA models over -preview / -exp models
    if (a.isPreview !== b.isPreview) return a.isPreview ? 1 : -1;

    // 2. Respect explicit free-tier-friendly GA priority when matched
    if (a.explicitIdx !== -1 || b.explicitIdx !== -1) {
      if (a.explicitIdx === -1) return 1;
      if (b.explicitIdx === -1) return -1;
      return a.explicitIdx - b.explicitIdx;
    }

    // 3. Within same stability class, prefer non-lite standard models
    if (a.isLite !== b.isLite) return a.isLite ? 1 : -1;

    // 4. Higher semantic version first
    if (b.version !== a.version) return b.version - a.version;

    // 5. Concrete pinned version before -latest alias
    if (a.isLatestAlias !== b.isLatestAlias) return a.isLatestAlias ? 1 : -1;

    return a.id.localeCompare(b.id);
  });

  return eligible[0].id;
}

function parseErrorDetail(rawText) {
  if (!rawText) return "";
  try {
    const parsed = JSON.parse(rawText);
    return parsed?.error?.message || rawText;
  } catch {
    return rawText;
  }
}

function assertGeminiConfigured() {
  if (!isGeminiConfigured()) {
    throw new AIProviderError({
      provider: "gemini",
      code: "INVALID_API_KEY",
      status: 401,
      retryable: false,
      fallbackEligible: false,
      message: "GEMINI_API_KEY is not configured in .env.local.",
    });
  }
}

async function fetchAvailableGeminiModels({ forceRefresh = false, timeoutMs = 4500 } = {}) {
  assertGeminiConfigured();

  const cache = getModelCacheStore();
  const now = Date.now();
  const currentKey = config.gemini.apiKey;

  if (!forceRefresh && cache.models && cache.apiKey === currentKey && now < cache.expiresAt) {
    return cache.models;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(GEMINI_API_BASE, {
      method: "GET",
      headers: {
        "x-goog-api-key": currentKey,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw classifyAIHttpError({
        provider: "gemini",
        status: response.status,
        detailText: parseErrorDetail(errorText),
      });
    }

    const data = await response.json();
    const models = Array.isArray(data?.models) ? data.models : [];

    cache.models = models;
    cache.apiKey = currentKey;
    cache.expiresAt = now + MODEL_CACHE_TTL_MS;

    return models;
  } catch (err) {
    if (err instanceof AIProviderError) throw err;
    const isTimeout = err?.name === "AbortError";
    throw new AIProviderError({
      provider: "gemini",
      code: isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
      status: isTimeout ? 504 : 502,
      retryable: true,
      fallbackEligible: true,
      cause: err,
      message: isTimeout
        ? "Timed out listing Google Gemini models."
        : `Failed to query Google Gemini models: ${err.message}`,
    });
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Resolves an active, free-tier-safe Google Gemini model ID for the requested tier.
 * Cached in memory for 10 minutes.
 */
export async function resolveGeminiModel(tierOrId = "flash", { forceRefresh = false } = {}) {
  const tier = getTierFromModelOrTier(tierOrId);
  const models = await fetchAvailableGeminiModels({ forceRefresh });
  return selectBestGeminiModel(models, tier) || DEFAULT_FALLBACK_MODELS[tier];
}

/**
 * Verifies Gemini key health & returns active resolved Flash/Pro model IDs for `/api/providers/status`.
 */
export async function verifyGeminiStatus({ forceRefresh = false } = {}) {
  if (!isGeminiConfigured()) {
    return {
      configured: false,
      status: "not_configured",
      webSearchEnabled: true,
      activeFlashModel: null,
      activeProModel: null,
      detail: "GEMINI_API_KEY not configured",
    };
  }

  try {
    const models = await fetchAvailableGeminiModels({ forceRefresh });
    const activeFlashModel = selectBestGeminiModel(models, "flash");
    const activeProModel = selectBestGeminiModel(models, "pro");

    if (!activeFlashModel && !activeProModel) {
      return {
        configured: true,
        status: "error",
        webSearchEnabled: true,
        activeFlashModel: null,
        activeProModel: null,
        detail: "No generateContent-capable Gemini models available for this API key",
      };
    }

    const displayModel = activeFlashModel || activeProModel;
    return {
      configured: true,
      status: "ok",
      webSearchEnabled: true,
      activeFlashModel,
      activeProModel,
      detail: `Live Web Search • ${displayModel}`,
    };
  } catch (err) {
    if (err instanceof AIProviderError && err.code === "INVALID_API_KEY") {
      return {
        configured: true,
        status: "invalid_key",
        webSearchEnabled: true,
        activeFlashModel: null,
        activeProModel: null,
        detail: err.message,
      };
    }

    if (err instanceof AIProviderError && err.code === "QUOTA_EXCEEDED") {
      return {
        configured: true,
        status: "quota_exceeded",
        webSearchEnabled: true,
        activeFlashModel: null,
        activeProModel: null,
        detail: err.message,
      };
    }

    return {
      configured: true,
      status: "unreachable",
      webSearchEnabled: true,
      activeFlashModel: null,
      activeProModel: null,
      detail: err.message || "Could not verify Gemini models endpoint",
    };
  }
}

function convertMessagesToGeminiPayload(messages, { enableSearch = true } = {}) {
  const systemParts = [];
  const contents = [];

  for (const msg of messages || []) {
    if (!msg || typeof msg.content !== "string" || !msg.content.trim()) continue;

    if (msg.role === "system") {
      systemParts.push({ text: msg.content });
      continue;
    }

    const geminiRole = msg.role === "assistant" ? "model" : "user";
    const lastContent = contents[contents.length - 1];

    if (lastContent && lastContent.role === geminiRole) {
      lastContent.parts.push({ text: msg.content });
    } else {
      contents.push({
        role: geminiRole,
        parts: [{ text: msg.content }],
      });
    }
  }

  if (contents.length === 0) {
    contents.push({ role: "user", parts: [{ text: "Hello" }] });
  }

  const payload = { contents };

  if (enableSearch) {
    payload.tools = [{ google_search: {} }];
  }

  if (systemParts.length > 0) {
    payload.systemInstruction = { parts: systemParts };
  }

  return payload;
}

function extractGeminiText(candidateResponse) {
  const parts = candidateResponse?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";

  return parts
    .map((part) => (typeof part?.text === "string" ? part.text : ""))
    .join("");
}

function isQuotaOrRateError(err) {
  return (
    err instanceof AIProviderError &&
    (err.code === "QUOTA_EXCEEDED" || err.code === "RATE_LIMITED" || err.status === 429)
  );
}

async function buildGeminiExecutionSteps(tier) {
  const steps = [];
  const primaryModel = await resolveGeminiModel(tier);

  steps.push({
    modelId: primaryModel,
    tier,
    enableSearch: true,
    fallbackNotice: null,
  });

  // Step 2: Retry same Gemini model without google_search grounding if Search quota hits 429
  steps.push({
    modelId: primaryModel,
    tier,
    enableSearch: false,
    fallbackNotice:
      tier === "pro"
        ? `Gemini Pro live web search free quota reached — answered with ${primaryModel} standard mode.`
        : `Gemini live web search free quota reached — answered with ${primaryModel} standard mode.`,
  });

  // Step 3 & 4: If user selected Pro tier and Free Tier limit:0 blocks Pro, step down to resolved Flash
  if (tier === "pro") {
    const flashModel = await resolveGeminiModel("flash");
    if (flashModel && flashModel !== primaryModel) {
      steps.push({
        modelId: flashModel,
        tier: "flash",
        enableSearch: true,
        fallbackNotice: `Gemini Pro free quota reached — stepped down to ${flashModel} (Live Web Search).`,
      });
      steps.push({
        modelId: flashModel,
        tier: "flash",
        enableSearch: false,
        fallbackNotice: `Gemini Pro & search quota reached — answered with ${flashModel} standard mode.`,
      });
    }
  }

  return steps;
}

async function executeSingleGeminiRequest({ modelId, messages, enableSearch, timeoutMs }) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const activeModel =
        attempt === 0
          ? modelId
          : await resolveGeminiModel(getTierFromModelOrTier(modelId), { forceRefresh: true });

      const response = await fetch(
        `${GEMINI_API_BASE}/${encodeURIComponent(activeModel)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": config.gemini.apiKey,
          },
          body: JSON.stringify(convertMessagesToGeminiPayload(messages, { enableSearch })),
          signal: controller.signal,
        }
      );

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        if (response.status === 404 && attempt === 0) {
          invalidateGeminiModelCache();
          continue;
        }
        throw classifyAIHttpError({
          provider: "gemini",
          status: response.status,
          detailText: parseErrorDetail(errorText),
        });
      }

      const data = await response.json();
      const text = extractGeminiText(data);
      if (!text) {
        throw new AIProviderError({
          provider: "gemini",
          code: "EMPTY_RESPONSE",
          status: 502,
          retryable: true,
          fallbackEligible: true,
          message: "No response received from Google Gemini.",
        });
      }

      return { content: text, modelUsed: activeModel };
    } catch (err) {
      if (err instanceof AIProviderError) throw err;
      const isTimeout = err?.name === "AbortError";
      throw new AIProviderError({
        provider: "gemini",
        code: isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
        status: isTimeout ? 504 : 502,
        retryable: true,
        fallbackEligible: true,
        cause: err,
        message: isTimeout
          ? "Google Gemini request timed out."
          : `Failed to reach Google Gemini: ${err.message}`,
      });
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new AIProviderError({
    provider: "gemini",
    code: "MODEL_UNAVAILABLE",
    status: 404,
    fallbackEligible: true,
    message: "Google Gemini model could not be resolved.",
  });
}

async function executeSingleGeminiStream({
  modelId,
  messages,
  enableSearch,
  timeoutMs,
  onToken,
  signal,
}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    const onExternalAbort = () => controller.abort();
    if (signal) {
      if (signal.aborted) controller.abort();
      else signal.addEventListener("abort", onExternalAbort, { once: true });
    }

    let emittedContent = "";

    try {
      const activeModel =
        attempt === 0
          ? modelId
          : await resolveGeminiModel(getTierFromModelOrTier(modelId), { forceRefresh: true });

      const response = await fetch(
        `${GEMINI_API_BASE}/${encodeURIComponent(activeModel)}:streamGenerateContent?alt=sse`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": config.gemini.apiKey,
          },
          body: JSON.stringify(convertMessagesToGeminiPayload(messages, { enableSearch })),
          signal: controller.signal,
        }
      );

      if (!response.ok || !response.body) {
        const errorText = await response.text().catch(() => "");
        if (response.status === 404 && attempt === 0) {
          invalidateGeminiModelCache();
          continue;
        }
        const classified = classifyAIHttpError({
          provider: "gemini",
          status: response.status,
          detailText: parseErrorDetail(errorText),
        });
        classified.emittedContent = "";
        throw classified;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line || !line.startsWith("data:")) continue;

          const payloadStr = line.slice(5).trim();
          if (!payloadStr || payloadStr === "[DONE]") continue;

          let parsed;
          try {
            parsed = JSON.parse(payloadStr);
          } catch {
            continue;
          }

          if (parsed?.error) {
            throw classifyAIHttpError({
              provider: "gemini",
              status: parsed.error.code || 502,
              detailText: parsed.error.message || "",
            });
          }

          const chunkText = extractGeminiText(parsed);
          if (chunkText) {
            emittedContent += chunkText;
            onToken?.(chunkText);
          }
        }
      }

      if (!emittedContent) {
        const emptyErr = new AIProviderError({
          provider: "gemini",
          code: "EMPTY_RESPONSE",
          status: 502,
          retryable: true,
          fallbackEligible: true,
          message: "Google Gemini stream ended with no content.",
        });
        emptyErr.emittedContent = "";
        throw emptyErr;
      }

      return { content: emittedContent, modelUsed: activeModel };
    } catch (err) {
      if (err instanceof AIProviderError) {
        err.emittedContent = emittedContent;
        throw err;
      }
      const isTimeout = err?.name === "AbortError" && !signal?.aborted;
      const wrapped = new AIProviderError({
        provider: "gemini",
        code: isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
        status: isTimeout ? 504 : 502,
        retryable: true,
        fallbackEligible: true,
        cause: err,
        message: isTimeout
          ? "Google Gemini stream timed out."
          : `Google Gemini streaming error: ${err.message}`,
      });
      wrapped.emittedContent = emittedContent;
      throw wrapped;
    } finally {
      clearTimeout(timeout);
      if (signal) {
        signal.removeEventListener("abort", onExternalAbort);
      }
    }
  }

  throw new AIProviderError({
    provider: "gemini",
    code: "MODEL_UNAVAILABLE",
    status: 404,
    fallbackEligible: true,
    message: "Google Gemini streaming model could not be resolved.",
  });
}

/**
 * Sends a non-streaming request to Google Gemini with Google Search Grounding enabled.
 * Automatically degrades cleanly on 429 (`google_search` -> standard mode -> `pro` to `flash` step-down).
 */
export async function createGeminiCompletion({
  messages,
  model = "gemini-2.5-flash",
  timeoutMs = 20000,
}) {
  assertGeminiConfigured();
  const tier = getTierFromModelOrTier(model);
  const steps = await buildGeminiExecutionSteps(tier);

  let lastError = null;
  for (const step of steps) {
    try {
      const res = await executeSingleGeminiRequest({
        modelId: step.modelId,
        messages,
        enableSearch: step.enableSearch,
        timeoutMs,
      });
      return {
        content: res.content,
        modelUsed: res.modelUsed,
        fallbackNotice: step.fallbackNotice,
      };
    } catch (err) {
      lastError = err;
      if (!isQuotaOrRateError(err)) {
        throw err;
      }
    }
  }

  throw lastError;
}

/**
 * Streams a Google Gemini completion over SSE (`?alt=sse`) with Google Search Grounding enabled.
 * Automatically degrades cleanly on 429 (`google_search` -> standard mode -> `pro` to `flash` step-down).
 */
export async function streamGeminiCompletion({
  messages,
  model = "gemini-2.5-flash",
  timeoutMs = 30000,
  onToken,
  onFallbackNotice,
  signal,
}) {
  assertGeminiConfigured();
  const tier = getTierFromModelOrTier(model);
  const steps = await buildGeminiExecutionSteps(tier);

  let lastError = null;
  for (const step of steps) {
    let chunkEmitted = false;
    try {
      const res = await executeSingleGeminiStream({
        modelId: step.modelId,
        messages,
        enableSearch: step.enableSearch,
        timeoutMs,
        signal,
        onToken: (token) => {
          if (!chunkEmitted && step.fallbackNotice) {
            onFallbackNotice?.(step.fallbackNotice, step.modelId);
          }
          chunkEmitted = true;
          onToken?.(token);
        },
      });
      return {
        content: res.content,
        modelUsed: res.modelUsed,
        fallbackNotice: step.fallbackNotice,
      };
    } catch (err) {
      if (signal?.aborted || err?.emittedContent) {
        throw err;
      }
      lastError = err;
      if (!isQuotaOrRateError(err)) {
        throw err;
      }
    }
  }

  throw lastError;
}

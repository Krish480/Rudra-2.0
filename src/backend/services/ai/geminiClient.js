/**
 * Direct Google Gemini REST Client (Standard & SSE Streaming) with Dynamic Model Resolution
 * and Live Google Search Grounding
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
 * Selects the newest, non-deprecated Google Gemini model ID for a given tier ("flash" | "pro")
 * from the `/v1beta/models` response list. Exported for unit testing.
 */
export function selectBestGeminiModel(rawModels, tier = "flash") {
  const normalizedTier = tier === "pro" ? "pro" : "flash";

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
      const isPreview = lower.includes("preview");
      const isExp = lower.includes("-exp");
      const isLatestAlias = lower.endsWith("-latest");

      return {
        id,
        version,
        isLite,
        isPreview,
        isExp,
        isLatestAlias,
      };
    });

  if (eligible.length === 0) {
    return null;
  }

  // Prefer non-lite Flash models whenever at least one standard Flash model exists
  const nonLite = eligible.filter((m) => !m.isLite);
  const pool = normalizedTier === "flash" && nonLite.length > 0 ? nonLite : eligible;

  pool.sort((a, b) => {
    if (b.version !== a.version) return b.version - a.version;
    if (a.isExp !== b.isExp) return a.isExp ? 1 : -1;
    if (a.isPreview !== b.isPreview) return a.isPreview ? 1 : -1;
    if (a.isLatestAlias !== b.isLatestAlias) return a.isLatestAlias ? 1 : -1;
    return a.id.localeCompare(b.id);
  });

  return pool[0].id;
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
 * Resolves an active, non-deprecated Google Gemini model ID for the requested tier
 * (`"flash"` | `"pro"` or logical ID like `"gemini-2.5-flash"` / `"gemini-2.5-pro"`).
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

function convertMessagesToGeminiPayload(messages) {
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

  const payload = {
    contents,
    tools: [{ google_search: {} }],
  };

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

/**
 * Sends a non-streaming request to Google Gemini with Google Search Grounding enabled.
 * Dynamically resolves the active model ID for the requested tier and self-heals on 404.
 */
export async function createGeminiCompletion({
  messages,
  model = "gemini-2.5-flash",
  timeoutMs = 20000,
}) {
  assertGeminiConfigured();

  const tier = getTierFromModelOrTier(model);
  let resolvedModel = await resolveGeminiModel(tier);

  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(
        `${GEMINI_API_BASE}/${encodeURIComponent(resolvedModel)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": config.gemini.apiKey,
          },
          body: JSON.stringify(convertMessagesToGeminiPayload(messages)),
          signal: controller.signal,
        }
      );

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        if (response.status === 404 && attempt === 0) {
          invalidateGeminiModelCache();
          resolvedModel = await resolveGeminiModel(tier, { forceRefresh: true });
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

      return text;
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
}

/**
 * Streams a Google Gemini completion over SSE (`?alt=sse`) with Google Search Grounding enabled.
 * Dynamically resolves the active model ID for the requested tier and self-heals on 404.
 */
export async function streamGeminiCompletion({
  messages,
  model = "gemini-2.5-flash",
  timeoutMs = 30000,
  onToken,
  signal,
}) {
  assertGeminiConfigured();

  const tier = getTierFromModelOrTier(model);
  let resolvedModel = await resolveGeminiModel(tier);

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
      const response = await fetch(
        `${GEMINI_API_BASE}/${encodeURIComponent(resolvedModel)}:streamGenerateContent?alt=sse`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": config.gemini.apiKey,
          },
          body: JSON.stringify(convertMessagesToGeminiPayload(messages)),
          signal: controller.signal,
        }
      );

      if (!response.ok || !response.body) {
        const errorText = await response.text().catch(() => "");
        if (response.status === 404 && attempt === 0) {
          invalidateGeminiModelCache();
          resolvedModel = await resolveGeminiModel(tier, { forceRefresh: true });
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

      return { content: emittedContent };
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
}

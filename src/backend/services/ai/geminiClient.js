/**
 * Direct Google Gemini REST Client (Standard & SSE Streaming) with Live Web Search Grounding
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] Gemini client must only be accessed on the server side.");
}

import config, { isGeminiConfigured } from "@backend/config/env";
import { AIProviderError, classifyAIHttpError } from "@backend/services/ai/aiError";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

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

    // Gemini requires alternating user/model turns; merge consecutive same-role messages safely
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

/**
 * Sends a non-streaming request to Google Gemini with Google Search Grounding enabled.
 */
export async function createGeminiCompletion({
  messages,
  model = "gemini-2.5-flash",
  timeoutMs = 20000,
}) {
  assertGeminiConfigured();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(
      `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`,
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

/**
 * Streams a Google Gemini completion over SSE (`?alt=sse`) with Google Search Grounding enabled.
 */
export async function streamGeminiCompletion({
  messages,
  model = "gemini-2.5-flash",
  timeoutMs = 30000,
  onToken,
  signal,
}) {
  assertGeminiConfigured();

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
      `${GEMINI_API_BASE}/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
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

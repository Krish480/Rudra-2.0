/**
 * OpenRouter HTTP Client (Standard & SSE Streaming)
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] OpenRouter client must only be accessed on the server side.");
}

import axios from "axios";
import config from "@backend/config/env";
import { DEFAULT_AI_MODEL } from "@backend/config/allowlists";
import { AIProviderError, classifyAIHttpError } from "@backend/services/ai/aiError";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

function getOpenRouterHeaders() {
  return {
    Authorization: `Bearer ${config.openRouter.apiKey}`,
    "Content-Type": "application/json",
    "HTTP-Referer": config.appUrl || "http://localhost:3000",
    "X-Title": "Rudra 2.0",
  };
}

function extractOpenRouterErrorText(data) {
  if (!data) return "";
  if (typeof data === "string") {
    try {
      const parsed = JSON.parse(data);
      return parsed?.error?.message || data;
    } catch {
      return data;
    }
  }
  return data?.error?.message || data?.message || "";
}

/**
 * Sends a non-streaming chat completion request to OpenRouter.
 */
export async function createChatCompletion({ messages, timeoutMs = 15000, model = DEFAULT_AI_MODEL }) {
  try {
    const response = await axios.post(
      OPENROUTER_URL,
      { model, messages },
      {
        headers: getOpenRouterHeaders(),
        timeout: timeoutMs,
      }
    );

    if (response.data?.error) {
      throw classifyAIHttpError({
        provider: "openrouter",
        status: response.data.error.code || 502,
        detailText: response.data.error.message || "",
      });
    }

    const choices = response.data?.choices;
    if (!Array.isArray(choices) || choices.length === 0 || !choices[0]?.message?.content) {
      throw new AIProviderError({
        provider: "openrouter",
        code: "EMPTY_RESPONSE",
        status: 502,
        retryable: true,
        fallbackEligible: true,
        message: "No response received from OpenRouter.",
      });
    }

    return choices[0].message.content;
  } catch (err) {
    if (err instanceof AIProviderError) throw err;

    const status = err?.response?.status || null;
    if (status) {
      throw classifyAIHttpError({
        provider: "openrouter",
        status,
        detailText: extractOpenRouterErrorText(err.response?.data),
        cause: err,
      });
    }

    const isTimeout = err?.code === "ECONNABORTED";
    throw new AIProviderError({
      provider: "openrouter",
      code: isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
      status: isTimeout ? 504 : 502,
      retryable: true,
      fallbackEligible: true,
      cause: err,
      message: isTimeout
        ? "OpenRouter request timed out."
        : `Failed to connect to OpenRouter: ${err.message}`,
    });
  }
}

/**
 * Streams a chat completion from OpenRouter using SSE (`stream: true`).
 * Invokes `onToken(delta)` as text chunks arrive.
 * Throws classified AIProviderError if upstream rejects streaming or fails mid-stream, attaching `emittedContent`.
 */
export async function streamChatCompletion({
  messages,
  model = DEFAULT_AI_MODEL,
  timeoutMs = 25000,
  onToken,
  signal,
}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", onExternalAbort, { once: true });
  }

  let emittedContent = "";

  try {
    const response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: getOpenRouterHeaders(),
      body: JSON.stringify({ model, messages, stream: true }),
      signal: controller.signal,
    });

    if (!response.ok || !response.body) {
      const errorText = await response.text().catch(() => "");
      const classified = classifyAIHttpError({
        provider: "openrouter",
        status: response.status,
        detailText: extractOpenRouterErrorText(errorText),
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
        if (!line || line.startsWith(":")) continue;
        if (!line.startsWith("data:")) continue;

        const payload = line.slice(5).trim();
        if (payload === "[DONE]") {
          if (!emittedContent) {
            const emptyErr = new AIProviderError({
              provider: "openrouter",
              code: "EMPTY_RESPONSE",
              status: 502,
              retryable: true,
              fallbackEligible: true,
              message: "OpenRouter stream completed with empty content.",
            });
            emptyErr.emittedContent = "";
            throw emptyErr;
          }
          return { content: emittedContent };
        }

        try {
          const parsed = JSON.parse(payload);
          if (parsed?.error) {
            throw classifyAIHttpError({
              provider: "openrouter",
              status: parsed.error.code || 502,
              detailText: parsed.error.message || "",
            });
          }
          const delta = parsed?.choices?.[0]?.delta?.content;
          if (typeof delta === "string" && delta.length > 0) {
            emittedContent += delta;
            onToken?.(delta);
          }
        } catch (parseErr) {
          if (parseErr instanceof SyntaxError) {
            continue;
          }
          throw parseErr;
        }
      }
    }

    if (!emittedContent) {
      const emptyErr = new AIProviderError({
        provider: "openrouter",
        code: "EMPTY_RESPONSE",
        status: 502,
        retryable: true,
        fallbackEligible: true,
        message: "OpenRouter stream ended with no content.",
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
      provider: "openrouter",
      code: isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
      status: isTimeout ? 504 : 502,
      retryable: true,
      fallbackEligible: true,
      cause: err,
      message: isTimeout
        ? "OpenRouter stream timed out."
        : `OpenRouter streaming error: ${err.message}`,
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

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

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

function getOpenRouterHeaders() {
  return {
    Authorization: `Bearer ${config.openRouter.apiKey}`,
    "Content-Type": "application/json",
    "HTTP-Referer": "http://localhost:3000",
    "X-Title": "Rudra 2.0",
  };
}

/**
 * Sends a non-streaming chat completion request to OpenRouter.
 *
 * @param {object} options
 * @param {Array<{ role: string, content: string }>} options.messages
 * @param {number} [options.timeoutMs=15000]
 * @param {string} [options.model]
 * @returns {Promise<string>} Assistant message content
 */
export async function createChatCompletion({ messages, timeoutMs = 15000, model = DEFAULT_AI_MODEL }) {
  const response = await axios.post(
    OPENROUTER_URL,
    { model, messages },
    {
      headers: getOpenRouterHeaders(),
      timeout: timeoutMs,
    }
  );

  const choices = response.data?.choices;
  if (!Array.isArray(choices) || choices.length === 0 || !choices[0]?.message?.content) {
    const err = new Error("No response received from Rudra AI service.");
    err.code = "EMPTY_RESPONSE";
    throw err;
  }

  return choices[0].message.content;
}

/**
 * Streams a chat completion from OpenRouter using SSE (`stream: true`).
 * Invokes `onToken(delta)` as text chunks arrive.
 * Throws if upstream rejects streaming or fails mid-stream, attaching `emittedContent`.
 *
 * @param {object} options
 * @param {Array<{ role: string, content: string }>} options.messages
 * @param {string} [options.model]
 * @param {number} [options.timeoutMs=25000]
 * @param {(token: string) => void} options.onToken
 * @param {AbortSignal} [options.signal]
 * @returns {Promise<{ content: string }>}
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
      const err = new Error(`OpenRouter streaming request failed (${response.status}): ${errorText.slice(0, 200)}`);
      err.status = response.status;
      err.emittedContent = "";
      throw err;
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
            const emptyErr = new Error("OpenRouter stream completed with empty content.");
            emptyErr.code = "EMPTY_RESPONSE";
            emptyErr.emittedContent = "";
            throw emptyErr;
          }
          return { content: emittedContent };
        }

        try {
          const parsed = JSON.parse(payload);
          if (parsed?.error) {
            throw new Error(parsed.error.message || "Upstream stream error");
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
      const emptyErr = new Error("OpenRouter stream ended with no content.");
      emptyErr.code = "EMPTY_RESPONSE";
      emptyErr.emittedContent = "";
      throw emptyErr;
    }

    return { content: emittedContent };
  } catch (err) {
    err.emittedContent = emittedContent;
    throw err;
  } finally {
    clearTimeout(timeout);
    if (signal) {
      signal.removeEventListener("abort", onExternalAbort);
    }
  }
}

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { pcmToWav } from "@backend/services/tts/wav";
import { generateSpeech, TTSError } from "@backend/services/tts/ttsProvider";
import {
  INDIAN_VOICE_PRESETS,
  validateTtsVoice,
} from "@backend/config/allowlists";
import {
  inferVoiceRegion,
  resolveIndianPresetVoiceId,
} from "@backend/services/tts/elevenLabsVoices";

describe("wav encoder", () => {
  it("writes a valid 44-byte RIFF/WAVE PCM header and Int16 payload", () => {
    const samples = new Float32Array([0, 0.5, -0.5, 1.5, -1.5]);
    const wav = pcmToWav(samples, 24000, 1);

    assert.equal(wav.toString("ascii", 0, 4), "RIFF");
    assert.equal(wav.readUInt32LE(4), 36 + samples.length * 2);
    assert.equal(wav.toString("ascii", 8, 12), "WAVE");
    assert.equal(wav.toString("ascii", 12, 16), "fmt ");
    assert.equal(wav.readUInt16LE(20), 1); // PCM
    assert.equal(wav.readUInt16LE(22), 1); // mono
    assert.equal(wav.readUInt32LE(24), 24000);
    assert.equal(wav.readUInt16LE(34), 16); // 16-bit
    assert.equal(wav.toString("ascii", 36, 40), "data");
    assert.equal(wav.readUInt32LE(40), samples.length * 2);
    assert.equal(wav.byteLength, 44 + samples.length * 2);

    // Clamping verification at indices 3 (+1.5 -> 32767) and 4 (-1.5 -> -32768)
    assert.equal(wav.readInt16LE(44 + 3 * 2), 0x7fff);
    assert.equal(wav.readInt16LE(44 + 4 * 2), -0x8000);
  });

  it("throws on invalid PCM input", () => {
    assert.throws(() => pcmToWav(null), /Invalid or empty PCM data/);
  });
});

describe("ttsProvider orchestrator", () => {
  it("rejects empty text, unknown providers, and unallowlisted voices", async () => {
    await assert.rejects(
      () => generateSpeech({ text: "   " }),
      (err) => err instanceof TTSError && err.status === 400
    );

    await assert.rejects(
      () => generateSpeech({ text: "hello", provider: "unknown_engine" }),
      (err) => err instanceof TTSError && err.status === 400 && err.code === "invalid_provider"
    );

    await assert.rejects(
      () => generateSpeech({ text: "hello", voiceId: "../etc/passwd" }),
      (err) => err instanceof TTSError && err.status === 400 && err.code === "invalid_voice"
    );
  });

  it("returns primary ElevenLabs audio when it succeeds", async () => {
    const fakeMp3 = new Uint8Array([1, 2, 3]).buffer;
    const result = await generateSpeech({
      text: "Hello Rudra",
      adapters: {
        elevenLabs: async () => ({
          audioBuffer: fakeMp3,
          contentType: "audio/mpeg",
          provider: "elevenlabs",
        }),
        kokoro: async () => {
          throw new Error("Should not invoke fallback");
        },
      },
    });

    assert.equal(result.provider, "elevenlabs");
    assert.equal(result.contentType, "audio/mpeg");
  });

  it("falls back to Kokoro on 429 and 5xx ElevenLabs errors", async () => {
    const fakeWav = new Uint8Array([82, 73, 70, 70]).buffer;

    for (const status of [429, 500, 503]) {
      const result = await generateSpeech({
        text: "Fallback test",
        voiceId: "af_heart",
        adapters: {
          elevenLabs: async () => {
            throw new TTSError({
              provider: "elevenlabs",
              code: status === 429 ? "rate_limit" : "upstream_5xx",
              status,
              fallbackEligible: true,
              message: "Simulated failure",
            });
          },
          kokoro: async ({ voiceId }) => ({
            audioBuffer: fakeWav,
            contentType: "audio/wav",
            provider: "kokoro",
            selectedVoice: voiceId,
          }),
        },
      });

      assert.equal(result.provider, "kokoro");
      assert.equal(result.contentType, "audio/wav");
      assert.equal(result.selectedVoice, "af_heart");
      assert.equal(typeof result.fallbackNotice, "string");
    }
  });

  it("sets ELEVENLABS_QUOTA_EXCEEDED fallbackCode when ElevenLabs hits quota and Kokoro succeeds", async () => {
    const fakeWav = new Uint8Array([82, 73, 70, 70]).buffer;
    const result = await generateSpeech({
      text: "Quota fallback test",
      adapters: {
        elevenLabs: async () => {
          throw new TTSError({
            provider: "elevenlabs",
            code: "quota_exceeded",
            status: 402,
            fallbackEligible: true,
            message: "Quota exceeded",
          });
        },
        kokoro: async () => ({
          audioBuffer: fakeWav,
          contentType: "audio/wav",
          provider: "kokoro",
        }),
      },
    });

    assert.equal(result.provider, "kokoro");
    assert.equal(result.fallbackCode, "ELEVENLABS_QUOTA_EXCEEDED");
    assert.match(result.fallbackNotice, /ElevenLabs token limit reached/);
  });

  it("supports Indian voice presets and custom My Voices region/preset resolution", () => {
    assert.equal(INDIAN_VOICE_PRESETS.length, 6);
    const rajuCheck = validateTtsVoice("indian_raju");
    assert.equal(rajuCheck.valid, true);
    assert.equal(rajuCheck.isIndianPreset, true);
    assert.equal(rajuCheck.preset.envVar, "ELEVENLABS_VOICE_RAJU");

    const customVoices = [
      { id: "voice1234567890", name: "Raju - Clear, Natural & Warm", labels: { accent: "indian" } },
      { id: "voice0987654321", name: "Studio Narrator", labels: { accent: "american" } },
    ];

    assert.equal(inferVoiceRegion(customVoices[0]), "indian");
    assert.equal(inferVoiceRegion(customVoices[1]), "american");
    assert.equal(resolveIndianPresetVoiceId("indian_raju", customVoices), "voice1234567890");
  });

  it("does NOT fall back to Kokoro on 401/403 non-fallback-eligible errors", async () => {
    let kokoroCalled = false;

    await assert.rejects(
      () =>
        generateSpeech({
          text: "No fallback on 401",
          adapters: {
            elevenLabs: async () => {
              throw new TTSError({
                provider: "elevenlabs",
                code: "invalid_api_key",
                status: 401,
                fallbackEligible: false,
                message: "Invalid API key",
              });
            },
            kokoro: async () => {
              kokoroCalled = true;
              return {};
            },
          },
        }),
      (err) => err instanceof TTSError && err.status === 401 && err.code === "invalid_api_key"
    );

    assert.equal(kokoroCalled, false);
  });

  it("throws all_providers_failed (502) when both ElevenLabs and Kokoro fail", async () => {
    await assert.rejects(
      () =>
        generateSpeech({
          text: "Both fail",
          adapters: {
            elevenLabs: async () => {
              throw new TTSError({
                provider: "elevenlabs",
                code: "upstream_5xx",
                status: 502,
                fallbackEligible: true,
                message: "ElevenLabs down",
              });
            },
            kokoro: async () => {
              throw new TTSError({
                provider: "kokoro",
                code: "kokoro_init_failed",
                fallbackEligible: false,
                message: "Kokoro missing",
              });
            },
          },
        }),
      (err) => err instanceof TTSError && err.code === "all_providers_failed" && err.status === 502
    );
  });
});

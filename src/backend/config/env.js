/**
 * Server-Side Centralized Environment Configuration & Validation
 * Rudra 2.0
 */

if (typeof window !== "undefined") {
  throw new Error("[Config Error] Environment configuration must only be accessed on the server side.");
}

const REQUIRED_ENV_VARS = [
  "DB_HOST",
  "DB_USER",
  "DB_PASSWORD",
  "DB_NAME",
  "JWT_SECRET",
  "OPENROUTER_API_KEY",
  "ELEVENLABS_API_KEY",
];

const DEFAULT_JWT_PLACEHOLDERS = [
  "your_jwt_secret_here",
  "replace_with_128_char_random_hex_secret",
  "secret",
  "jwt_secret",
  "change_me",
  "123456",
  "password",
];

const GOOGLE_PLACEHOLDERS = new Set([
  "",
  "your_google_client_id_here",
  "your_google_client_secret_here",
]);

const GEMINI_PLACEHOLDERS = new Set([
  "",
  "your_gemini_api_key_here",
]);

function normalizeOptionalVoiceId(val) {
  const trimmed = String(val || "").trim();
  if (!trimmed || /^your_.*_here$/i.test(trimmed)) return "";
  return trimmed;
}

function validateConfig() {
  const missing = [];

  for (const key of REQUIRED_ENV_VARS) {
    const val = process.env[key];
    if (!val || typeof val !== "string" || val.trim() === "") {
      missing.push(key);
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `[Config Error] Missing or empty required environment variable(s): ${missing.join(", ")}. Please check your .env.local configuration.`
    );
  }

  const jwtSecret = process.env.JWT_SECRET.trim();
  if (jwtSecret.length < 32 || DEFAULT_JWT_PLACEHOLDERS.includes(jwtSecret.toLowerCase())) {
    throw new Error(
      "[Config Error] JWT_SECRET does not meet minimum security strength requirements (must be at least 32 characters and cannot use default placeholders)."
    );
  }

  const rawAppUrl = (process.env.APP_URL || "http://localhost:3000").trim();
  const appUrl = rawAppUrl.replace(/\/+$/, "") || "http://localhost:3000";

  return {
    appUrl,
    db: {
      host: process.env.DB_HOST.trim(),
      user: process.env.DB_USER.trim(),
      password: process.env.DB_PASSWORD,
      name: process.env.DB_NAME.trim(),
    },
    jwt: {
      secret: jwtSecret,
    },
    google: {
      clientId: (process.env.GOOGLE_CLIENT_ID || "").trim(),
      clientSecret: (process.env.GOOGLE_CLIENT_SECRET || "").trim(),
    },
    gemini: {
      apiKey: (process.env.GEMINI_API_KEY || "").trim(),
    },
    openRouter: {
      apiKey: process.env.OPENROUTER_API_KEY.trim(),
    },
    elevenLabs: {
      apiKey: process.env.ELEVENLABS_API_KEY.trim(),
      indianVoices: {
        raju: normalizeOptionalVoiceId(process.env.ELEVENLABS_VOICE_RAJU),
        monika: normalizeOptionalVoiceId(process.env.ELEVENLABS_VOICE_MONIKA),
        anil: normalizeOptionalVoiceId(process.env.ELEVENLABS_VOICE_ANIL),
        pari: normalizeOptionalVoiceId(process.env.ELEVENLABS_VOICE_PARI),
        anika: normalizeOptionalVoiceId(process.env.ELEVENLABS_VOICE_ANIKA),
        mahi: normalizeOptionalVoiceId(process.env.ELEVENLABS_VOICE_MAHI),
      },
    },
  };
}

const config = validateConfig();

/**
 * Returns true when optional Google OAuth 2.0 credentials are configured.
 * Allows local email/password auth to operate independently when unset.
 */
export function isGoogleAuthConfigured() {
  const { clientId, clientSecret } = config.google;
  return (
    !GOOGLE_PLACEHOLDERS.has(clientId) &&
    !GOOGLE_PLACEHOLDERS.has(clientSecret)
  );
}

/**
 * Returns true when optional direct Google Gemini API credentials are configured.
 */
export function isGeminiConfigured() {
  return !GEMINI_PLACEHOLDERS.has(config.gemini.apiKey);
}

export default config;

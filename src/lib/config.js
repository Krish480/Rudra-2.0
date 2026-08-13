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
  "secret",
  "jwt_secret",
  "change_me",
  "123456",
  "password",
];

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

  return {
    db: {
      host: process.env.DB_HOST.trim(),
      user: process.env.DB_USER.trim(),
      password: process.env.DB_PASSWORD,
      name: process.env.DB_NAME.trim(),
    },
    jwt: {
      secret: jwtSecret,
    },
    openRouter: {
      apiKey: process.env.OPENROUTER_API_KEY.trim(),
    },
    elevenLabs: {
      apiKey: process.env.ELEVENLABS_API_KEY.trim(),
    },
  };
}

const config = validateConfig();

export default config;

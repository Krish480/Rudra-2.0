import { register } from "node:module";

// Populate deterministic test env vars if not already provided so config/env.js loads cleanly
process.env.DB_HOST ||= "localhost";
process.env.DB_USER ||= "rudra_test";
process.env.DB_PASSWORD ||= "test_password_placeholder";
process.env.DB_NAME ||= "rudra_test_db";
process.env.JWT_SECRET ||= "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
process.env.OPENROUTER_API_KEY ||= "test_openrouter_key";
process.env.ELEVENLABS_API_KEY ||= "test_elevenlabs_key";

register(new URL("./loader.mjs", import.meta.url));

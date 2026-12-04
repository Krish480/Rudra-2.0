# Rudra 2.0 — AI Voice & Chat Assistant

Rudra 2.0 is a full-stack Next.js 16 (App Router) AI assistant featuring real-time SSE token streaming, direct **Google Gemini** integration with **Live Google Search Grounding**, **OpenRouter** free model routing with automatic fallback, persistent MySQL conversations & user memory, **ElevenLabs Neural + local Kokoro-82M v1.0 ONNX TTS**, a live HiDPI Voice Studio visualizer, `/api/providers/status` quota monitoring, Google OAuth 2.0 authentication, and an interactive 3D WebGL **Rudra Presence** voice overlay.

---

## Architecture Overview

```text
rudra_2.0/
├── src/
│   ├── app/                      # Thin Next.js App Router entrypoints ONLY (pages & /api/*)
│   │   ├── api/
│   │   │   ├── auth/             # register, login, logout, me, google, google/callback, google/unlink
│   │   │   ├── chat/             # SSE streaming & Presence Mode JSON endpoint
│   │   │   ├── conversations/    # List, create, rename (PATCH), delete (DELETE)
│   │   │   ├── memories/         # List, update, delete single/all user memories
│   │   │   ├── messages/[id]/    # Load owned conversation message history
│   │   │   ├── providers/status/ # Live 60s-cached health & quota telemetry
│   │   │   └── voice/            # ElevenLabs primary + Kokoro ONNX fallback synthesis
│   │   ├── login/, register/, profile/, settings/, page.js
│   │   ├── globals.css, layout.js
│   ├── frontend/                 # Client UI, 3D Presence scene, audio analyzer, views & styles
│   │   ├── components/
│   │   │   ├── auth/             # AuthShell, GoogleAuthButton, PasswordField, UserAvatar
│   │   │   ├── chat/             # ChatArea, ChatInput, MessageBubble
│   │   │   ├── layout/           # Header
│   │   │   ├── markdown/         # MarkdownRenderer
│   │   │   ├── presence/         # RudraPresence, PresenceScene, RudraCore, NeuralNetwork, OrbitalRings, RadialEnergy, PresenceParticles, presence.css
│   │   │   ├── settings/         # VoicePreviewVisualizer (60fps HiDPI Canvas + Web Audio AnalyserNode), AiVoiceSettings
│   │   │   ├── sidebar/          # Sidebar (search, inline rename/delete, profile footer)
│   │   │   └── theme/            # ThemeToggle
│   │   ├── lib/                  # aiSettings.js, presenceAudio.js, theme.js
│   │   ├── styles/               # theme.css (Obsidian Dark & Daylight Glass tokens)
│   │   └── views/                # ChatView, LoginView, RegisterView, ProfileView, SettingsView
│   └── backend/                  # Server-side config, MySQL, middleware & services
│       ├── config/               # env.js (startup validation), allowlists.js
│       ├── db/                   # db.js, schema.sql, scripts/ (patch-001..003, audit-indexes.js, inspect-memories.js)
│       ├── middleware/           # auth.js, rate-limit.js, validation.js (64KB limit, SameOrigin guard)
│       ├── services/
│       │   ├── ai/               # geminiClient.js, openRouterClient.js, chatService.js, memoryService.js, titleService.js, aiError.js
│       │   ├── tts/              # ttsProvider.js, ttsError.js, wav.js, providers/{elevenLabsProvider,kokoroProvider}.js
│       │   ├── authService.js
│       │   ├── conversationService.js
│       │   └── googleOAuthService.js
│       └── utils/                # logger.js (structured JSON + credential redaction)
└── tests/                        # Zero-dependency Node.js unit test suite (node:test)
```

- **Path Aliases (`jsconfig.json`):** `@/*` → `./src/*`, `@frontend/*` → `./src/frontend/*`, `@backend/*` → `./src/backend/*`.
- **Routing Rule:** `src/app/**/page.js` renders `@frontend/views/*` client views, and `src/app/api/**/route.js` handles HTTP parsing, auth, rate-limiting, and status mapping while delegating domain logic to `@backend/*`.

---

## Key Capabilities

### 1. Authentication & Google OAuth 2.0
- **Local Email/Password Auth:** Username & Gmail/email registration (`bcryptjs` hashing, min 8-char password), constant-time login protection, and signed `HS256` JWT sessions stored strictly in `HttpOnly`, `SameSite=lax` cookies (`rudra_token`).
- **Google Sign-In & Account Linking:** Optional OAuth 2.0 authorization code flow (`GET /api/auth/google`, `/api/auth/google/callback`, `POST /api/auth/google/unlink`) with CSRF state verification (`rudra_oauth_state`) and verified email linking.
- **Database Support:** Supported natively in `src/backend/db/schema.sql`, with idempotent upgrade script `src/backend/db/scripts/patch-003-google-auth.sql` for existing MySQL deployments.

### 2. Multi-Model AI Routing, Live Web Search & SSE Streaming
- **Direct Google Gemini (`gemini-2.5-flash` & `gemini-2.5-pro`):**
  - Dynamic `/v1beta/models` resolution (`resolveGeminiModel`) cached for 10 minutes, prioritizing free-tier-safe GA models ahead of `-preview`/`-exp` variants and filtering out `-tts`/`-image`/`-lite` variants.
  - Real-time **Google Search Grounding** (`tools: [{ google_search: {} }]`) with live UTC date/time system context.
  - **Smart Free-Tier Resilience:** Automatically retries without grounding tools on HTTP `429`, steps `pro` down to `flash` if Pro free quota is `0`, and cleanly falls back to `openrouter/free` if Gemini is exhausted.
- **OpenRouter Free Tier Models:** `openrouter/free` (Auto Router), `meta-llama/llama-3.3-70b-instruct:free`, `google/gemma-3-27b-it:free`, and `mistralai/mistral-small-3.1-24b-instruct:free` with automatic fallback on `429`/`404`/`503`/`402`.
- **Background Tasks Isolation:** Async conversation titling (`titleService.js`) and memory extraction (`memoryService.js`) always use `openrouter/free` so background tasks never consume Pro/user-selected quotas or trigger UI error banners.

### 3. Dual TTS Engine, Voice Studio & 3D Rudra Presence
- **ElevenLabs Neural Primary (`eleven_multilingual_v2`):** Expressive cloud speech with default + allowlisted studio voices and actionable error classification (`ELEVENLABS_QUOTA_EXCEEDED`, `ELEVENLABS_RATE_LIMITED`, `ELEVENLABS_AUTH_ERROR`).
- **Kokoro Local ONNX (`onnx-community/Kokoro-82M-v1.0-ONNX`):** Powered by `kokoro-js`, cached in `globalThis`, serialized via an async queue, and served as `audio/wav` via `RawAudio.toWav()` or `wav.js` PCM conversion. Automatically activates as fallback in `auto` mode or directly via Voice Studio (`/settings`).
- **Live Quota & Engine Telemetry (`/api/providers/status` & `/settings`):** Displays live ElevenLabs remaining character quota meters, Kokoro ONNX status, OpenRouter credits/status, and resolved Gemini Flash/Pro Live Web Search model names, alongside a 60fps HiDPI Canvas Harmonic Wave & Spectrum audio preview stage.
- **3D Rudra Presence Mode:** Full-screen Three.js / React Three Fiber 6-layer orb (`RudraCore`, `NeuralNetwork`, `OrbitalRings`, `RadialEnergy`, `PresenceParticles`) with Web Audio FFT frequency reactivity, pointer parallax, distinct state colors (`idle`, `listening`, `thinking`, `speaking`, `error`), whisper status pill, live speech transcript, and tap-to-interrupt mic controls.

---

## Prerequisites

- **Node.js** 20+ (tested on Node 23)
- **MySQL** 8.0+
- **OpenRouter API Key** ([openrouter.ai/keys](https://openrouter.ai/keys))
- **ElevenLabs API Key** ([elevenlabs.io](https://elevenlabs.io/app/settings/api-keys))
- *(Optional)* **Google Gemini API Key** ([aistudio.google.com/apikey](https://aistudio.google.com/apikey)) for direct Gemini models & Live Google Search grounding
- *(Optional)* **Google OAuth Client Credentials** for Sign in / Link with Google

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your credentials:
   ```bash
   cp .env.example .env.local
   ```
   **Required in `.env.local`:**
   - `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` — MySQL connection details
   - `JWT_SECRET` — Strong random secret (>= 32 chars; generate with `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`)
   - `OPENROUTER_API_KEY` — OpenRouter API key
   - `ELEVENLABS_API_KEY` — ElevenLabs API key

   **Optional in `.env.local`:**
   - `GEMINI_API_KEY` — Enables `Gemini 2.5 Flash` & `Gemini 2.5 Pro` with Live Google Search grounding
   - `APP_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` — Enables Google OAuth 2.0 Sign-In & account linking (`{APP_URL}/api/auth/google/callback`)

3. **Initialize MySQL schema (and apply patches for existing DBs):**
   ```bash
   mysql -u root -p < src/backend/db/schema.sql

   # Existing databases upgrading from earlier releases:
   mysql -u root -p rudra_db < src/backend/db/scripts/patch-001-memories-unique.sql
   mysql -u root -p rudra_db < src/backend/db/scripts/patch-002-add-indexes.sql
   mysql -u root -p rudra_db < src/backend/db/scripts/patch-003-google-auth.sql
   ```

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

---

## API Endpoints

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | No | Register local user with username, email & password (3/hr rate limit) |
| `POST` | `/api/auth/login` | No | Authenticate via email or username and set `rudra_token` cookie (5/15m) |
| `POST` | `/api/auth/logout` | Yes | Clear session cookie |
| `GET` | `/api/auth/me` | Yes | Fetch authenticated profile, avatar, provider status & conversation count |
| `GET` | `/api/auth/google` | Opt | Start Google OAuth flow (`?mode=link` requires active session; `?check=1` verifies config) |
| `GET` | `/api/auth/google/callback` | No | Complete OAuth code exchange, create/login/link user |
| `POST` | `/api/auth/google/unlink` | Yes | Unlink Google account when a local password exists |
| `GET` | `/api/conversations` | Yes | List owned conversations |
| `POST` | `/api/conversations` | Yes | Create conversation (20/15m rate limit, max 100/user) |
| `PATCH` | `/api/conversations/[id]` | Yes | Rename an owned conversation (`{ title }`, max 100 chars) |
| `DELETE` | `/api/conversations/[id]` | Yes | Delete an owned conversation (cascades messages) |
| `GET` | `/api/messages/[id]` | Yes | Load messages for an owned conversation |
| `POST` | `/api/chat` | Yes | Chat turn (`{ message, conversationId, model?, isPresence? }`); SSE streaming or JSON in Presence Mode (20/15m) |
| `POST` | `/api/voice` | Yes | Synthesize speech (`{ text, provider?, voiceId? }`) via ElevenLabs or Kokoro ONNX (30/15m) |
| `GET` | `/api/providers/status` | Yes | Live 60s-cached health & quota telemetry (`?refresh=1` to bypass cache) |
| `GET` | `/api/memories` | Yes | List stored user memories |
| `PUT` | `/api/memories` | Yes | Update a stored memory (`{ id, content }`, max 500 chars) |
| `DELETE` | `/api/memories` | Yes | Delete one memory (`?id=...`) or clear all (`?all=true`) |

---

## Scripts & Verification

```bash
# Run automated unit tests (node:test)
npm test

# Run ESLint
npm run lint

# Build for production
npm run build
```

# Rudra 2.0 — AI Voice & Chat Assistant

Rudra 2.0 is a full-stack Next.js 16 (App Router) AI assistant featuring real-time SSE token streaming, persistent MySQL conversations & user memory, multi-model & multi-voice selection, ElevenLabs TTS with optional local Kokoro fallback, and an interactive 3D Three.js **Presence Mode**.

---

## Architecture Overview

```text
rudra_2.0/
├── src/
│   ├── app/                  # Thin Next.js App Router entrypoints ONLY (pages & /api/*)
│   ├── frontend/             # Client UI, 3D Presence scene, audio analyzer, views & styles
│   │   ├── components/       # chat/, layout/, markdown/, presence/, settings/, sidebar/, theme/
│   │   ├── lib/              # aiSettings.js, presenceAudio.js
│   │   ├── styles/           # theme.css (dark/light design tokens)
│   │   └── views/            # ChatView, LoginView, RegisterView, ProfileView
│   └── backend/              # Server-side config, MySQL, middleware & services
│       ├── config/           # env.js (startup validation), allowlists.js
│       ├── db/               # db.js, schema.sql, scripts/
│       ├── middleware/       # auth.js, rate-limit.js, validation.js
│       ├── services/
│       │   ├── ai/           # openRouterClient.js, chatService.js, memoryService.js, titleService.js
│       │   ├── tts/          # ttsProvider.js, ttsError.js, wav.js, providers/
│       │   ├── authService.js
│       │   └── conversationService.js
│       └── utils/            # logger.js
└── tests/                    # Zero-dependency Node.js test suite (node:test)
```

- **Path Aliases (`jsconfig.json`):** `@/*` → `./src/*`, `@frontend/*` → `./src/frontend/*`, `@backend/*` → `./src/backend/*`.
- **Routing Rule:** `src/app/**/page.js` wraps `@frontend/views/*`, and `src/app/api/**/route.js` handles HTTP parsing/status codes and delegates all business logic to `@backend/*`.

---

## Prerequisites

- **Node.js** 20+ (tested on Node 23)
- **MySQL** 8.0+
- **OpenRouter API Key** ([openrouter.ai/keys](https://openrouter.ai/keys))
- **ElevenLabs API Key** ([elevenlabs.io](https://elevenlabs.io/app/settings/api-keys))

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
   Required variables in `.env.local` (validated on startup by `src/backend/config/env.js`):
   - `DB_HOST` — MySQL host (e.g. `localhost`)
   - `DB_USER` — MySQL user
   - `DB_PASSWORD` — MySQL password
   - `DB_NAME` — Database name (e.g. `rudra_db`)
   - `JWT_SECRET` — Strong random secret (>= 32 chars; generate with `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`)
   - `OPENROUTER_API_KEY` — OpenRouter API key
   - `ELEVENLABS_API_KEY` — ElevenLabs API key

   *(Optional)* For local offline TTS fallback via Kokoro, install `kokoro-js`:
   ```bash
   npm install kokoro-js
   ```

3. **Initialize MySQL schema:**
   ```bash
   mysql -u root -p < src/backend/db/schema.sql
   ```
   Optional read-only database inspection scripts:
   ```bash
   node src/backend/db/scripts/inspect-memories.js
   node src/backend/db/scripts/audit-indexes.js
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
| `POST` | `/api/auth/register` | No | Register a new user (rate-limited: 3/hr) |
| `POST` | `/api/auth/login` | No | Authenticate user and set `rudra_token` `HttpOnly` cookie (5/15m) |
| `POST` | `/api/auth/logout` | Yes | Clear `rudra_token` cookie |
| `GET` | `/api/auth/me` | Yes | Fetch authenticated user profile & conversation count |
| `GET` | `/api/conversations` | Yes | List user conversations (newest first) |
| `POST` | `/api/conversations` | Yes | Create conversation (20/15m rate limit, max 100/user) |
| `PATCH` | `/api/conversations/[id]` | Yes | Rename an owned conversation (`{ title }`, max 100 chars) |
| `DELETE` | `/api/conversations/[id]` | Yes | Delete an owned conversation (cascades messages) |
| `GET` | `/api/messages/[id]` | Yes | Load messages for an owned conversation |
| `POST` | `/api/chat` | Yes | Send chat turn (`{ message, conversationId, model?, isPresence? }`); streams SSE tokens or returns JSON in Presence Mode (20/15m) |
| `POST` | `/api/voice` | Yes | Synthesize speech (`{ text, provider?, voiceId? }`) via ElevenLabs or Kokoro fallback (10/15m) |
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

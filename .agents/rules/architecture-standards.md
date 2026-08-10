---
trigger: always_on
---

# Rudra Architecture Standards

Follow a modular architecture.

Frontend:
- Keep UI components focused and reusable.
- Separate presentation from business logic where practical.
- Avoid large monolithic components.
- Keep API communication isolated from UI where appropriate.

Backend:
- Keep API routes/controllers focused.
- Move reusable business logic into service/lib modules.
- Keep database operations separate from presentation logic.
- Validate authentication and authorization at server boundaries.

Database:
- Use migrations/schema management rather than creating tables during normal requests.
- Use parameterized queries.
- Maintain foreign-key relationships.
- Add indexes where justified by query patterns.

AI:
- Keep LLM provider logic isolated.
- Keep prompt construction separate from API route handling.
- Keep memory extraction separate from normal chat processing.
- Never expose provider API keys to the browser.

Voice:
- Keep ElevenLabs integration isolated from chat logic.
- Support multiple voice configurations through data/configuration rather than duplicated code.

When a file becomes excessively large or handles unrelated responsibilities, propose modularization.
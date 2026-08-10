---
trigger: always_on
---

# Rudra Security Rules

Security is mandatory.

- Never expose API keys or database credentials.
- Never commit .env.local or secret files.
- Never hardcode secrets.
- Use environment variables for server secrets.
- Authentication must be server-validated.
- Prefer secure httpOnly cookies for session tokens.
- Protect authenticated API routes.
- Verify resource ownership before reading, modifying, or deleting user data.
- Use parameterized SQL queries.
- Validate and constrain user input.
- Prevent unauthorized conversation/message access.
- Add appropriate rate limiting for authentication and expensive AI endpoints.
- Do not log passwords, tokens, API keys, or sensitive user content unnecessarily.
- Never place secret environment variables in NEXT_PUBLIC_* variables.
- Do not weaken security merely to make a feature work.
- If an existing implementation is insecure, flag it before replacing it.
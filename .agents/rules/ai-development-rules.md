---
trigger: always_on
---

# Rudra AI Development Rules

Rudra's AI system must be designed for extensibility.

AI provider integrations must be abstracted so providers/models can be changed without rewriting the chat UI.

The architecture should support future capabilities such as:
- multiple AI models
- streaming responses
- web search
- tool calling
- file analysis
- image understanding
- voice interaction
- persistent memory
- scheduled tasks
- external integrations

Do not tightly couple future capabilities to the main chat component.

Chat responses should support:
- Markdown
- code blocks
- syntax highlighting
- copy actions
- regeneration
- message editing where supported
- streaming
- error recovery

Memory must be handled carefully:
- store only useful long-term information
- avoid unnecessary personal data
- allow future user control over memories
- do not inject irrelevant memory into every request
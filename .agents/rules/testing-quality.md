---
trigger: always_on
---

# Rudra Quality Assurance

Do not consider a feature complete merely because the code compiles.

For every meaningful feature:

1. Inspect affected code.
2. Implement the feature.
3. Check lint/type/build errors where available.
4. Test relevant API behavior.
5. Test important UI states.
6. Check responsive behavior.
7. Check error handling.
8. Check authentication/authorization implications.
9. Verify that existing functionality was not broken.

For bug fixes:
- Reproduce or identify the root cause first.
- Fix the root cause instead of masking symptoms.
- Avoid unrelated refactoring unless necessary.
- Verify the fix after implementation.

Never claim a feature is working without reasonable validation.
# Contributing

## Code conventions

- Use TypeScript and Preact for extension code. Follow the existing component
  and utility boundaries, and keep shared attendance logic in `utils/policy.ts`.
- Prefer descriptive names, explicit types at module boundaries, and guards for
  untrusted data. Avoid `any` and do not silently suppress errors.
- Keep observed Zoho response shapes in `types/zoho-api.ts` and shared internal
  models in `types/`. Document only observed fields, and validate JSON at runtime
  instead of treating response types as proof that data is valid.
- Put user-visible messages in `utils/locales/` and use the translation helpers
  in `utils/i18n.ts`. See the translations section of the core specification
  when adding a language.
- Add focused tests for behavior changes. Keep tests independent of real Zoho
  accounts and credentials.
- Use Prettier for formatting: two-space indentation, double quotes, semicolons,
  trailing commas, and a 100-character print width. Existing line endings are
  preserved to avoid unrelated churn.

## Checks

Install dependencies with `pnpm install`, then run:

```sh
pnpm format          # Format supported project files
pnpm format:check    # Check formatting without changing files
pnpm run compile     # Type-check
pnpm test            # Run tests (Node.js 22.6 or newer)
pnpm run build       # Build the Chrome extension
```

Generated files and `pnpm-lock.yaml` are excluded from formatting. Use
`pnpm run build:firefox` to check the Firefox build when relevant.

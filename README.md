# Tribeo

*Find your tribe. Meet in real life.* Expo + Supabase.

The product is specified in `MASTER_PROJECT_PROMPT.md`. Status and founder tasks are in `PROGRESS.md`.

```bash
npm install
npm start            # Expo dev server
npm run typecheck && npm run lint && npm test
npm run test:db      # migrations + database tests on a local Postgres
npm run i18n:build   # after editing scripts/i18n/strings.tsv
```

Secrets live in `.env.local` and `.env.secrets` (both git-ignored); see `.env.example`.

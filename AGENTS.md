# Agent notes

Single app: `joca-app`. Package notes are in its gitignored `CLAUDE.local.md`. Operator and security detail: [HANDOFF.md](HANDOFF.md).

- Events, elections and candidates have no CMS. Edit `joca-app/prisma/seed.ts`, then run `bunx prisma db seed`. A removed candidate who already has votes stays on the ballot, and the seed warns about it.
- The public demo (`DEMO_MODE=true`) takes no personal details. A new form that collects them must be disabled there and refused in `lib/auth.ts`.
- On Supabase (the client's original deployment), use it as hosted Postgres only. Keep the Data API disabled and the `anon` / `authenticated` grants on `public` revoked.

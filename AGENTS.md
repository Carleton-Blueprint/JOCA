# Agent notes

Single app: `joca-app` (Next.js + Better Auth + Prisma). Deeper package notes live in its gitignored `CLAUDE.local.md`. Operator/security detail: [HANDOFF.md](HANDOFF.md).

## Auth & data boundaries

- **Login / sessions / subscriptions / votes** → Better Auth + Prisma on Postgres (`joca-app`).
- **Editorial content (events, elections, candidates)** → Prisma models `Event`, `Election`, `Candidate` in the same database. Read through `joca-app/src/lib/content.ts`. Edit the sample content in `joca-app/prisma/seed.ts` and rerun `bunx prisma db seed`. The seed upserts fixed ids, so reruns are safe.
- Do **not** use Supabase Auth or the Supabase Data API for frontend login.
- Votes are Prisma `Vote` rows. `electionId` references `Election.id`. `(candidateId, electionId)` references `Candidate(id, electionId)`, so a vote cannot point at another election's candidate.

## Database

Neon Postgres. `DATABASE_URL` is the pooled connection string, used by the running app. `DIRECT_URL` is the direct one, used by `prisma migrate` and the seed (`prisma.config.ts`).

## Demo mode

`DEMO_MODE=true` turns on the public demo. `isDemoMode()` in `joca-app/src/lib/demo.ts` is the only switch. It shows a banner in the root layout, a **Try the demo** button on `/login`, and hides the real contact details and social links in the footer. The button calls `signInAsDemoMember` (`joca-app/src/app/login/actions.ts`). That action resets the shared `demo@example.com` account to an approved, paid member with no votes, then signs in. The demo takes no personal details: the sign-up, password sign-in and account forms stay visible with their buttons disabled, and `lib/auth.ts` refuses `/sign-up/email` and `/update-user`. When `DEMO_MODE` is unset, nothing demo-related renders and the action refuses.

## Supabase

The client's original deployment used Supabase as **hosted Postgres only**. If you deploy on Supabase, keep the Data API disabled and the `anon` / `authenticated` grants on `public` revoked. Recurring `schema "pg_pgrst_no_exposed_schemas" does not exist` logs are expected with the Data API off. Silence SQL and re-enable caveats: [HANDOFF.md](HANDOFF.md) §3.2 and [docs/0003-choice-of-auth&db.md](docs/0003-choice-of-auth%26db.md).

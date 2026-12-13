# JOCA deploy and local setup

Companion to [HANDOFF.md](../HANDOFF.md). Covers local development and production deploys for `joca-app`.

---

## Prerequisites

| Tool | Used for |
|------|----------|
| [Bun](https://bun.sh/) | `joca-app` package manager and scripts |
| Stripe CLI | Local webhook forwarding (optional but recommended) |
| Access | Neon, Vercel, Stripe, Resend |

---

## Repository layout

```text
JOCA/
├── joca-app/          # Next.js site → Vercel
├── docs/              # ADRs + this guide
└── HANDOFF.md         # Client ownership / ops
```

Events and elections live in the app database (Prisma models `Event`, `Election`, `Candidate`). There is no separate CMS.

---

## Database: Neon

1. Create a Neon project. The free plan is enough for the demo.
2. In the Neon console, open **Connect** and copy two connection strings:
   - With connection pooling on (host contains `-pooler`). Use it as `DATABASE_URL`. The running app uses it.
   - With connection pooling off. Use it as `DIRECT_URL`. `prisma migrate` and the seed use it.
3. From your machine, with both variables set, create the tables and load the sample content:

   ```bash
   cd joca-app
   bunx prisma migrate deploy
   bunx prisma db seed
   ```

### Edit events and elections

There is no admin UI for content yet. Edit the arrays in `joca-app/prisma/seed.ts`, then run `bunx prisma db seed` against the database. The seed upserts rows by fixed id, so you can rerun it. Removing a candidate from an election in the seed deletes that candidate and its votes. Removing an event or election from the seed does not delete it from the database.

The site caches the events and elections lists for about an hour (`cacheLife("hours")` in `joca-app/src/lib/content.ts`). Redeploy on Vercel to show edits at once.

---

## Local: joca-app (Next.js)

1. Copy the env template:

   ```bash
   cd joca-app
   cp .env.example .env
   ```

2. Fill in the required values (see `.env.example`). For a minimal local loop:

   - Point `DATABASE_URL` and `DIRECT_URL` at a Neon branch or a local Postgres.
   - Set `BETTER_AUTH_SECRET` (random 32+ bytes).
   - Keep `BETTER_AUTH_URL` and `NEXT_PUBLIC_BETTER_AUTH_URL` as `http://localhost:3000`.
   - Use Stripe **test** keys.
   - Set `DEMO_MODE=true` to try the demo login locally. It also turns sign-up and password sign-in off, so leave it unset to work on those.

3. Optional local shortcuts:

   - Set `NEXT_PUBLIC_SKIP_EMAIL_VERIFICATION=true` to skip Resend during UI work.
   - Or set `RESEND_API_KEY` and leave verification enabled (still uses `onboarding@resend.dev` until code is updated).

4. Install, generate the Prisma client, migrate, seed, and run:

   ```bash
   bun install
   bun prisma generate
   bun prisma migrate deploy   # or: bun prisma migrate dev
   bun prisma db seed
   bun run dev
   ```

5. Open `http://localhost:3000`.

### Local Stripe webhooks

```bash
stripe listen --forward-to localhost:3000/api/auth/stripe/webhook
```

Copy the CLI webhook signing secret into `STRIPE_WEBHOOK_SECRET`.

Ensure Prices in **test mode** use lookup keys:

- `senior-membership`
- `general-membership`
- `family-membership`
- `student-associate-membership`

---

## Production: Vercel (joca-app)

1. Import or link the GitHub repo in Vercel.
2. Set **Root Directory** to `joca-app`.
3. Add all production env vars from `.env.example` (never enable `NEXT_PUBLIC_SKIP_EMAIL_VERIFICATION` in prod).
4. Set:

   ```text
   BETTER_AUTH_URL=https://<your-domain>
   NEXT_PUBLIC_BETTER_AUTH_URL=https://<your-domain>
   ```

5. Deploy (`main`). Confirm the build runs `prisma generate` through `postinstall`.
6. Run pending migrations against production using `DIRECT_URL` (from a trusted machine):

   ```bash
   cd joca-app
   # With production DIRECT_URL in the environment:
   bun prisma migrate deploy
   ```

7. Attach the custom domain in Vercel, update the Better Auth URLs, and redeploy.

### Public demo deployment

The demo uses the same app with `DEMO_MODE=true` and sample content. Set these variables on the Vercel project:

| Variable | Value for the demo |
|----------|--------------------|
| `DATABASE_URL` | Neon pooled connection string |
| `DIRECT_URL` | Neon direct connection string |
| `BETTER_AUTH_SECRET` | Random 32+ bytes. It also derives the demo account password. |
| `BETTER_AUTH_URL`, `NEXT_PUBLIC_BETTER_AUTH_URL` | The deployment origin, such as `https://<project>.vercel.app` |
| `DEMO_MODE` | `true` |
| `STRIPE_SECRET_KEY` | A Stripe test key. The demo never charges, but the app does not start without a value. |
| `STRIPE_WEBHOOK_SECRET` | Any non-empty value. The production build fails without one. |
| `RESEND_API_KEY` | Any Resend key. The demo sends no email, but the app does not start without a value. |
| `JOCA_APPROVALS_EMAIL` | Optional. Inbox for new membership applications. |

The banner is rendered at build time. Redeploy after you change `DEMO_MODE`.

### Production Stripe webhook

Dashboard → Developers → Webhooks → endpoint:

```text
https://<your-domain>/api/auth/stripe/webhook
```

Events: `checkout.session.completed`, `customer.subscription.created|updated|deleted`.  
Paste the signing secret into Vercel as `STRIPE_WEBHOOK_SECRET`. Use the **live** secret key when cutting over.

---

## Production: Resend

1. Add and verify the JOCA sending domain (DNS records in Resend).
2. Create or rotate the API key and set it as `RESEND_API_KEY` on Vercel.
3. Change the `from` address in `joca-app/src/lib/resend.ts` from `onboarding@resend.dev` to an address on the verified domain, then redeploy.

---

## Smoke test after deploy

1. Sign up with a real inbox. The verification email arrives and its link works.
2. Complete checkout for one membership plan. You land on the success page, and Postgres has an active `subscription` row.
3. Confirm the elections page respects the active subscription.
4. Open the billing portal from the account UI.
5. Delete the test account. Its Stripe subscription is canceled and its Stripe customer is removed.
6. `/events` lists the seeded events with images.
7. Vote from a paid account. The `vote` row has the election id and the candidate id.
8. Demo only: on `/login`, click **Try the demo**. You land on `/elections` and can vote. Click it again after you sign out, and the vote is cleared.

---

## Rollback and incidents

| Issue | Action |
|-------|--------|
| Bad frontend deploy | Vercel → previous Deployment → Promote to Production |
| Auth or session outage | Check Neon status and `DATABASE_URL`. Confirm the Better Auth URLs match the domain. |
| Payments not activating | Stripe webhook delivery logs. Verify the secret and events. Check the `subscription` table. |
| Events or elections missing | Check that `bunx prisma db seed` ran against this database. Redeploy to clear the list cache. |
| Email not sending | Resend logs, domain verification, `RESEND_API_KEY` |

---

## Quick command cheat sheet

```bash
# App
cd joca-app && bun run dev
cd joca-app && bun run build && bun run start
cd joca-app && bun prisma migrate deploy
cd joca-app && bun prisma db seed

# Stripe local
stripe listen --forward-to localhost:3000/api/auth/stripe/webhook
```

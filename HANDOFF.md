# JOCA — Client Handoff Guide

Operational guide for running and owning the JOCA web stack after Blueprint handoff.

For step-by-step deploy and local setup, see [docs/DEPLOY.md](docs/DEPLOY.md).  
Env template: [joca-app/.env.example](joca-app/.env.example).

---

## 1. What you are receiving

| Piece               | Path / product                     | Role                                       |
| ------------------- | ---------------------------------- | ------------------------------------------ |
| Website (Next.js)   | `joca-app/` → **Vercel**           | Public site, auth, payments, voting UI     |
| Content             | Prisma models in the app database  | Events, elections, candidates              |
| Auth / app database | **Supabase** Postgres (via Prisma) | Users, sessions, subscriptions, votes      |
| Payments            | **Stripe**                         | Membership subscriptions + Customer Portal |
| Email               | **Resend**                         | Verification + membership approval emails  |

Architecture note: login accounts live in Supabase/Prisma (Better Auth). New signups are staff-approved before Stripe payment. Events, elections, candidates, and votes are Prisma tables in the same database. There is no separate CMS.

---

## 2. Account ownership transfer (do this first)

Invite client org admins (or transfer ownership) on every service before Blueprint access ends:

| Service      | What to transfer / invite       | Notes                                       |
| ------------ | ------------------------------- | ------------------------------------------- |
| GitHub       | Repo access (org preferred)     | Source of truth; Vercel deploys from `main` |
| Vercel       | Project `joca` (team transfer)  | Env vars, domains, production deploys       |
| Supabase     | Project `JOCA` (`ca-central-1`) | Database + connection strings               |
| Stripe       | Account access / ownership      | Test and live modes                         |
| Resend       | Account + verified domain       | Sending API key                             |

Also rotate any shared student credentials after transfer.

---

## 3. Service runbooks

### 3.1 Vercel (frontend)

- **App directory:** `joca-app` (Root Directory in Vercel project settings).
- **Framework:** Next.js; deploys on push to `main` (and preview branches).
- **Required env vars:** copy from [joca-app/.env.example](joca-app/.env.example). In production you **must** set:
  - `DATABASE_URL`, `DIRECT_URL`
  - `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `NEXT_PUBLIC_BETTER_AUTH_URL`
  - `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
  - `RESEND_API_KEY`, `JOCA_APPROVALS_EMAIL`
  - `JOCA_ETRANSFER_EMAIL` (optional; enables Interac e-Transfer instructions)
  - `JOCA_ETRANSFER_SECURITY_QUESTION` / `JOCA_ETRANSFER_SECURITY_ANSWER` (optional; bolded in copy)
  - `JOCA_ETRANSFER_INSTRUCTIONS` (optional freeform notes)
  - `JOCA_ADMIN_EMAILS` (optional; staff dashboard allowlist, else `JOCA_APPROVALS_EMAIL`)
- **Do not set** `NEXT_PUBLIC_SKIP_EMAIL_VERIFICATION=true` in production.
- **Do not set** `DEMO_MODE` on the real site. It is for the public demo only and adds a shared sample login (see [DEPLOY.md](docs/DEPLOY.md#public-demo-deployment)).
- After attaching a custom domain, update `BETTER_AUTH_URL` and `NEXT_PUBLIC_BETTER_AUTH_URL` to that origin (no trailing slash), then redeploy.

### 3.2 Supabase (app database)

- Used **only** as Postgres for Prisma/Better Auth (no Supabase Auth client in the app; do not use the Supabase JS Data API).
- Provide operators with:
  - Project URL / region
  - **Pooled** connection string → `DATABASE_URL`
  - **Direct** connection string → `DIRECT_URL` (migrations)
- **Security posture (intentional):**
  1. **Data API disabled** — PostgREST/`/rest/v1` is not an app access path.
  2. **Grants for `anon` / `authenticated` on `public` revoked** — no schema `USAGE` and no table/sequence/routine privileges on app tables.
  3. **RLS enabled** on `user`, `session`, `account`, `verification`, `vote`, `subscription`, and `_prisma_migrations`, with **no policies** (deny by default for API roles).
  4. Keep all app DB access **server-side via Prisma** using the database password. Never use the Supabase anon key from the browser against these tables.
- **Known log noise:** With the Data API off, Postgres may repeatedly log `schema "pg_pgrst_no_exposed_schemas" does not exist`. Harmless. To silence it (keep Data API disabled):

  ```sql
  CREATE SCHEMA IF NOT EXISTS pgrst_no_exposed_schemas;
  ALTER ROLE authenticator SET pgrst.db_schemas = 'pgrst_no_exposed_schemas';
  NOTIFY pgrst;
  ```

  If you later re-enable the Data API, reset that role setting first (e.g. `ALTER ROLE authenticator RESET pgrst.db_schemas; NOTIFY pgrst;`) and expose `public` again in project settings. See [Supabase troubleshooting](https://supabase.com/docs/guides/troubleshooting/schema-pg_pgrst_no_exposed_schemas-does-not-exist).

Schema changes: run Prisma migrations from `joca-app` (see [DEPLOY.md](docs/DEPLOY.md)).

### 3.3 Events and elections (app database)

Events and elections are Prisma tables in the app database. There is no CMS or admin UI for them yet.

| Table       | Holds                                                                                 |
| ----------- | ------------------------------------------------------------------------------------- |
| `event`     | Title, date, 24h `HH:mm` time, location, description, category, optional image URL    |
| `election`  | Title, category, voting start and end dates (inclusive, America/Toronto calendar days) |
| `candidate` | Name and ballot position, one row per candidate of an election                        |

Event categories are `Culture`, `Community`, and `Education`. Election categories are `Executive`, `Committee`, and `Referendum`. Votes reference the election and a candidate of that same election.

**Edit content:** change `joca-app/prisma/seed.ts`, then run `bunx prisma db seed` with `DATABASE_URL` and `DIRECT_URL` pointing at the target database. The seed upserts by fixed id, so you can rerun it. Removing a candidate from the seed deletes that candidate and its votes. See [DEPLOY.md](docs/DEPLOY.md#edit-events-and-elections) for caching.

### 3.4 Stripe (memberships)

Better Auth Stripe plugin endpoint:

```text
https://<YOUR_DOMAIN>/api/auth/stripe/webhook
```

**Plans / lookup keys** (must match Stripe Price lookup keys exactly):

| Plan name in code   | Lookup key                     |
| ------------------- | ------------------------------ |
| Senior              | `senior-membership`            |
| General             | `general-membership`           |
| Family              | `family-membership`            |
| Student / associate | `student-associate-membership` |

**Membership approval flow**

1. Member signs up (suggests a plan) and verifies email. The emailed link asks for the sign-up password, because anyone can sign up with an address they do not own.
2. App emails `JOCA_APPROVALS_EMAIL` with applicant details + a signed review link (`/admin/approve-membership?token=…`, 7 day expiry).
3. Staff pick/override the plan and **Approve** → app creates a Stripe Checkout Session and Resend-emails the member with card payment + (optional) Interac e-Transfer instructions. **Reject** notifies the member and blocks payment.
4. **Card path:** member pays via Stripe → Better Auth Stripe webhooks activate `Subscription` → Elections unlock; **Manage membership** (Customer Portal) appears when a Stripe subscription id exists.
5. **Interac e-Transfer path (manual):** member sends e-Transfer to `JOCA_ETRANSFER_EMAIL` outside Stripe. Staff reopen the same review link and click **Mark Interac e-Transfer as received** → app activates a local `Subscription` (`billingInterval=etransfer`, no Stripe subscription). This will **not** appear in the Stripe Dashboard.
6. Pending / approved-but-unpaid members can use Account / Sign Out; Elections nav is visible but the page stays payment-gated until an active subscription exists.

Set `JOCA_APPROVALS_EMAIL` on Vercel when the inbox address is known. Set `JOCA_ETRANSFER_EMAIL` (and optional `JOCA_ETRANSFER_SECURITY_QUESTION` / `JOCA_ETRANSFER_SECURITY_ANSWER` / `JOCA_ETRANSFER_INSTRUCTIONS`) to enable e-Transfer copy in emails and on `/payment`.

**Staff applications dashboard**

- URL: `/admin/applications`
- Access: signed-in Better Auth users whose email is in `JOCA_ADMIN_EMAILS` (comma-separated), or `JOCA_APPROVALS_EMAIL` if the allowlist is unset.
- Shows pending reviews and approved-but-unpaid members as cards (approve / reject / mark Interac received). Staff can also change the plan of an approved member who has not paid, and reopen a rejected application.
- Header bell shows a badge with the count of applications needing attention (awaiting review + awaiting payment) for those admins.

**Webhook events to subscribe:**

- `checkout.session.completed`
- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`

**Operator checklist**

1. Create Products + Prices in **test** and **live** with the lookup keys above.
2. Configure Customer Portal (cancel / update payment method) in both modes.
3. Add webhook endpoint pointing at the URL above; copy signing secret → `STRIPE_WEBHOOK_SECRET`.
4. Set `STRIPE_SECRET_KEY` on Vercel (`sk_test_…` vs `sk_live_…`).
5. Local forwarding: `stripe listen --forward-to localhost:3000/api/auth/stripe/webhook`.

Billing portal and checkout are wired in the app UI. Checkout links for new members are also created on staff approval. No Stripe Connect.

- **Price changes:** create the new Stripe Price and move the lookup key to it. No redeploy.
- **Deleting members:** use `/admin/members`. Deleting the row in the database does not cancel their Stripe subscription.

### 3.5 Resend (email)

- Used for **email verification**, **staff membership-application notices**, and **member approve/reject + payment link** emails (no password-reset flow in the product yet).
- Production still needs a verified JOCA domain and a real `from` address.
- Code currently sends from `onboarding@resend.dev` (`joca-app/src/lib/resend.ts`) — replace after DNS verification in Resend.
- Set `RESEND_API_KEY` and `JOCA_APPROVALS_EMAIL` on Vercel; keep Resend unset only for local work that also skips verification (approve URLs are logged to the server console when Resend is missing).

---

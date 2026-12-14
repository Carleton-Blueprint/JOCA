---
name: verify-joca
description: Launch a throwaway JOCA web app (joca-app, Next.js) with its own Postgres, drive it in a real browser like a user, and capture screenshots and database evidence. Use to prove a change to events, elections/voting, demo login, signup, payment or staff admin pages works in the running app, or to reproduce a bug there.
---

# Verify JOCA

The surface is the web UI in `joca-app`. Every run uses a production build and a fresh local Postgres cluster. It never touches Neon, which the local `.env` and the live demo share. Resend and Stripe keys are dummies, except in `services` mode.

Run all commands from the repo root.

## Prerequisites

- `bun install` has run in `joca-app/`.
- `bunx playwright install chromium` has run in `joca-app/`.
- PostgreSQL binaries (`initdb`, `pg_ctl`, `createdb`) are installed. The launcher looks on `PATH` and in the default install folders. Set `PG_BIN` otherwise.
- Ports 3100 and 55432 are free. Override with `VERIFY_APP_PORT` and `VERIFY_DB_PORT`.

Run the helpers with `node`.

## Launch

```bash
node .claude/skills/verify-joca/helpers/instance.mjs up        # public demo, DEMO_MODE=true
node .claude/skills/verify-joca/helpers/instance.mjs up site   # real site, DEMO_MODE unset
node .claude/skills/verify-joca/helpers/instance.mjs up services   # real site with real Stripe test mode and Resend
```

The demo turns sign-up off, so sign-up and staff journeys need `up site`. To cover everything, run launch, `drive.mjs all` and `down` once in each of the three modes.

`up services` reads `STRIPE_SECRET_KEY` (test keys only) and `RESEND_API_KEY` from `joca-app/.env`, and the Stripe test account needs the four plan prices. A run creates a customer and a payment in that account, deletes the customer afterwards, and sends mail to Resend's `delivered@resend.dev` test addresses. Use it after touching approval, payment, the webhook or an email template.

It creates the database, generates the Prisma client, migrates, seeds, builds and starts the app. It takes about a minute. Ready is the line `[verify-joca] READY at http://localhost:3100`, printed only after `/events` serves the seeded events.

One run per checkout, because `joca-app/.next` is shared. Do not run `bun dev` or `bun build` in this checkout during a run. After a run, `.next` holds the verification build. Rebuild before `bun start`.

If `up` fails it tears itself down and leaves `last-failed-setup.log` in this folder.

## Doctor

```bash
node .claude/skills/verify-joca/helpers/instance.mjs doctor
```

Read-only. Run it first whenever anything looks off. It checks that our process owns the port, the database is local and seeded, the app answers in the run's mode, and the build still matches the source. Any `FAIL` exits 1. Fix with `down` then `up`.

The source check covers `joca-app/src`, `prisma` and `public` changes that git can see, but not new untracked files. After adding a file, run `down` then `up`.

An interrupted agent turn can kill the app and Postgres. Doctor then fails on the port and database. Run `down` then `up`.

## Drive

```bash
node .claude/skills/verify-joca/helpers/drive.mjs all
node .claude/skills/verify-joca/helpers/drive.mjs elections events
```

| Mode | Journeys |
|------|----------|
| `up` | `demo-login`, `demo-lockdown`, `security-headers`, `events`, `date-hydration`, `elections`, `vote-stale-ballot` |
| `up site` | `signup`, `signup-again`, `signup-takeover`, `login-redirect`, `payment-pending`, `applications`, `staff-admin`, `admin-dates`, `events`, `date-hydration` |
| `up services` | `membership` |

`all` runs the journeys for the current mode and prints the ones it left out. Each gets a fresh browser context. They share one database, so restart the instance before trusting a rerun that depends on clean data.

Pick the journeys from [features/README.md](features/README.md). A change to shared code (auth, header, layout, Prisma schema) needs `all` in the demo and site modes, and `membership` too if it can affect payment.

For behaviour no journey covers, add one to `journeys` in `helpers/drive.mjs`. Use `t.step` for user actions, `t.check` for assertions, `t.soft` for assertions that should not stop the journey and `t.sql` for read-only queries. `verifiedApplicant(t)` makes a verified member by opening a verification link signed with this run's secret and entering the password. In `services` mode `membership` opens the link from the email Resend accepted. Prefer roles, labels and `data-testid` over CSS. Do not reach for server actions or write to the database to set up a state the UI can produce.

### Approval test

```bash
bun test ./.claude/skills/verify-joca/helpers/approval.test.ts
```

Run it with the instance up after touching `lib/membership-checkout.ts`. It runs the real approval code against the throwaway database with only Stripe and Resend faked, so it covers Stripe and Resend failures that no real run can force. Its fakes return errors the way the real SDKs do: Resend returns `{ error }` and does not throw.

### Seed test

```bash
bun test ./.claude/skills/verify-joca/helpers/seed.test.ts
```

Run it with the instance up after touching `prisma/seed.ts`. It reseeds the throwaway database and checks that stored ballots survive.

### No-Resend test

```bash
bun test ./.claude/skills/verify-joca/helpers/no-resend.test.ts
```

Run it with the instance up after touching the approval flow. It covers local development with no `RESEND_API_KEY`.

## Evidence

Everything lands in `.claude/skills/verify-joca/evidence/<timestamp>-<commit>-<mode>/`:

- `summary.md` has PASS or FAIL per journey.
- `<journey>/log.md` has each step, check, query result, browser console error and HTTP 5xx.
- `<journey>/NN-*.png` and `NN-*.aria.yml` show the state after each step.
- `server.log` is the app's output.

Open the screenshots before reporting. A proof needs the action, the resulting screen and the side effect (the database row). The folder name does not show uncommitted changes. Say so if the tree had any.

## Cleanup

```bash
node .claude/skills/verify-joca/helpers/instance.mjs down
```

It stops the app process this run started (only if it still owns the port), stops the run's Postgres and deletes `.run/`. It never kills by process name and never removes `evidence/`. Run it after every run, including failed ones.

## Not provable here

- Delivery to a person's inbox. `services` mode shows only that Resend accepted a message to its test address.
- Stripe calling this app, and the billing portal. The `membership` journey posts the webhook itself.
- In `demo` and `site` modes, anything that needs Stripe or Resend to succeed.
- Vercel behaviour and Neon connection pooling.

Report these as unverified. Never edit a database row to fake the step under test. When a later step needs a state only a real outside service can produce, write it to the throwaway database and log it with `t.note`.

## Upkeep

`/pstack:maintain-verification-skill` keeps the feature map in step with the app.

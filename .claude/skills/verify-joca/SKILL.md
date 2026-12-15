---
name: verify-joca
description: Launch a throwaway JOCA web app (joca-app, Next.js) with its own Postgres, drive it in a real browser like a user, and capture screenshots and database evidence. Use to prove a change to events, elections/voting, demo login, signup, payment or staff admin pages works in the running app, or to reproduce a bug there.
---

# Verify JOCA

Every run uses a production build and a fresh local Postgres cluster. It never touches Neon, which the local `.env` and the live demo share. Resend and Stripe keys are dummies, except in `services` mode.

Run all commands from the repo root. First time: `bun install` and `bunx playwright install chromium` in `joca-app/`. PostgreSQL must be installed.

## Run

```bash
node .claude/skills/verify-joca/helpers/instance.mjs up            # public demo, DEMO_MODE=true
node .claude/skills/verify-joca/helpers/instance.mjs up site       # real site, DEMO_MODE unset
node .claude/skills/verify-joca/helpers/instance.mjs up services   # real site with real Stripe test mode and Resend
node .claude/skills/verify-joca/helpers/instance.mjs doctor        # run first whenever anything looks off
node .claude/skills/verify-joca/helpers/drive.mjs all              # or journey names
node .claude/skills/verify-joca/helpers/instance.mjs down          # after every run, including failed ones
```

`services` mode creates a customer and a payment in the Stripe test account and sends mail to Resend's test addresses. Use it after touching approval, payment, the webhook or an email template.

One run per checkout, because `joca-app/.next` is shared. Do not run `bun dev` or `bun build` in this checkout during a run. After a run, rebuild before `bun start`.

## Choose what to drive

Pick journeys from [features/README.md](features/README.md). A change to shared code (auth, header, layout, Prisma schema) needs `all` in the demo and site modes, and `membership` too if it can affect payment.

For behaviour no journey covers, add one to `journeys` in `helpers/drive.mjs`. Prefer roles, labels and `data-testid` over CSS. Do not reach for server actions or write to the database to set up a state the UI can produce.

## Tests

Run each from the repo root with `bun test ./.claude/skills/verify-joca/helpers/<file>`. All but the last need an instance up.

| File | Run after touching |
|------|--------------------|
| `approval.test.ts` | `lib/membership-checkout.ts`. Covers Stripe and Resend failures that no real run can force. |
| `seed.test.ts` | `prisma/seed.ts` |
| `no-resend.test.ts` | the approval flow. Covers local development with no `RESEND_API_KEY`. |
| `feature-map.test.ts` | `features/` or the journey list in `drive.mjs` |

## Evidence

Open the screenshots in `evidence/` before reporting. A proof needs the action, the resulting screen and the side effect (the database row).

## Not provable here

- Delivery to a person's inbox. `services` mode shows only that Resend accepted a message to its test address.
- Stripe calling this app, and the billing portal. The `membership` journey posts the webhook itself.
- In `demo` and `site` modes, anything that needs Stripe or Resend to succeed.
- Vercel behaviour and Neon connection pooling.

Report these as unverified. Never edit a database row to fake the step under test. When a later step needs a state only a real outside service can produce, write it to the throwaway database and log it with `t.note`.

## Upkeep

`/pstack:maintain-verification-skill` keeps the feature map in step with the app.

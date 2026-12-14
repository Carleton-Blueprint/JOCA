# Demo login

A visitor to the public demo becomes an approved, paid member with one click, sees that the site is a demo, and can vote.

## Sub-features

- `DEMO-1` button signs in and lands on `/elections`
- `DEMO-2` banner shown and real contact details hidden
- `DEMO-3` repeat login clears the demo member's votes

Every login also restores the member's profile, password and subscription, recreates a deleted account and lands on `/elections`, whatever `?redirect=` says.

## How to get to it (user POV)

Open `/login` and choose **Try the demo**.

## Driving it with Playwright (drive.mjs)

Preconditions: demo mode. Command: `drive.mjs demo-login`.

- **Sign in.** Click `getByRole("button", { name: "Try the demo" })`. The URL becomes `/elections` and `/api/auth/get-session` returns `demo@example.com`.
- **Check the page.** The demo banner shows and the real contact details are hidden.
- **Check the account.** The database row is verified, approved, has an active subscription with no Stripe id, and 0 votes.
- **Vote and sign out.** Vote once, open `header button[aria-haspopup="menu"]`, choose **Sign Out**. The URL becomes `/login`.
- **Sign in again.** Click **Try the demo**. Votes are 0 and all 3 elections offer **View details & Vote**.

## Gotchas

- The account is shared. One visitor's repeat login clears another's votes.
- The banner is rendered at build time. Changing `DEMO_MODE` needs a rebuild.
- With `DEMO_MODE` unset, `doctor` checks that the banner is absent. No journey checks that the footer contacts come back. Look under `up site` if you touch `isDemoMode` or the footer.
- The sign-up page also links to **Try the demo**. Not driven.

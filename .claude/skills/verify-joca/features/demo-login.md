# Demo login

A visitor to the public demo becomes an approved, paid member with one click, sees that the site is a demo, and can vote.

## Sub-features

- `DEMO-1` button signs in and lands on `/elections`
- `DEMO-2` banner shown and real contact details hidden
- `DEMO-3` repeat login clears the demo member's votes

## How to get to it (user POV)

Open `/login` and choose **Try the demo**.

## Driving it with Playwright (drive.mjs)

Command: `drive.mjs demo-login` (demo mode).

## Gotchas

- With `DEMO_MODE` unset, no journey checks that the footer contacts come back. Look under `up site` if you touch `isDemoMode` or the footer.
- The sign-up page also links to **Try the demo**. Not driven.

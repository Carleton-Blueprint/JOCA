# Login redirect

`/login?redirect=` sends a member to a chosen page after sign-in, and never to another origin. The email confirmation page treats its `callbackURL` the same way.

## Sub-features

- A same-origin path is followed after sign-in.
- An off-site value is ignored, both when signing in and when already signed in.
- An off-site `callbackURL` on `/email-verification/confirm` falls back to `/pending`.

## How to get to it (user POV)

Staff open an approval link while signed out and choose Sign in. An attacker would send a crafted `/login` link.

## Driving it with Playwright (drive.mjs)

Command: `drive.mjs login-redirect` (site mode). The signed-in redirect in demo mode is in `drive.mjs demo-lockdown`.

## Gotchas

- Test encoded forms as well as plain URLs. Add new ones to `OFF_SITE`.

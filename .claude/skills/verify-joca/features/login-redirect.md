# Login redirect

`/login?redirect=` sends a member to a chosen page after sign-in, and never to another origin. The email confirmation page treats its `callbackURL` the same way.

## Sub-features

- A same-origin path is followed after sign-in.
- An off-site value is ignored, both when signing in and when already signed in.
- An off-site `callbackURL` on `/email-verification/confirm` falls back to `/pending`.

## How to get to it (user POV)

Staff open an approval link while signed out and choose Sign in. An attacker would send a crafted `/login` link.

## Driving it with Playwright (drive.mjs)

`login-redirect` (site mode) covers the sign-in form and the confirmation page. `demo-lockdown` covers the signed-in redirect in demo mode. Both use `redirectStaysHome`, which serves a fake page at `evil.example`.

## Gotchas

- Browsers read `\` as `/` and drop tabs and newlines, so test the encoded forms in `OFF_SITE`.
- A refused sign-in drops `redirect`, and so does the demo login.
- Most protected pages send a signed-out visitor to bare `/login`, so nothing brings them back.

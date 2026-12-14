# Login redirect

`/login?redirect=` sends a member back to the page they came from, and never to another origin.

## Sub-features

- A same-origin path is followed after sign-in.
- An off-site value is ignored, both when signing in and when already signed in.

## How to get to it (user POV)

Staff open an approval link while signed out and choose Sign in. An attacker would send a crafted `/login` link.

## Driving it with Playwright (drive.mjs)

`login-redirect` (site mode) covers the sign-in form. `demo-lockdown` covers the signed-in redirect in demo mode. Both use `redirectStaysHome`, which serves a fake page at `evil.example`.

## Gotchas

- Browsers read `\` as `/` and drop tabs and newlines, so test the encoded forms in `OFF_SITE`.

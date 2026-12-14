# Demo lockdown

Everyone on the public demo shares one account. It takes no personal details, and its forms stay visible but cannot be sent.

## Sub-features

- `LOCK-1` sign-up button disabled, Enter does nothing, server answers 403
- `LOCK-2` password sign-in button disabled, **Try the demo** enabled
- `LOCK-3` account buttons disabled, profile change and account deletion answer 403
- `LOCK-4` one visitor cannot list or end another visitor's sessions
- `LOCK-5` off-site `?redirect=` values stay on the app for a signed-in visitor

## How to get to it (user POV)

Open **Sign up** or **Log in**, or use the demo and open **Account**.

## Driving it with Playwright (drive.mjs)

Command: `drive.mjs demo-lockdown` (demo mode).

## Gotchas

- A visitor can still vote and save events. Neither stores anything personal.
- `/email-verification?email=...` still shows **Resend** in demo mode. The server refuses it, so the button only shows an error.
- The demo redirect from `/email-verification/confirm` is not driven.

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

Preconditions: demo mode (`instance.mjs up`). Command: `drive.mjs demo-lockdown`.

- **Sign-up.** Open `/signup`. The note shows and **Create Account** is disabled. Press Enter in Email. No `POST /api/auth/` request is sent.
- **Direct request.** `POST /api/auth/sign-up/email` from the page returns 403 and no user row appears.
- **Sign-in.** On `/login`, **Sign In** is disabled and **Try the demo** is enabled.
- **Account.** After the demo login, the three account buttons are disabled. `POST /api/auth/update-user` returns 403 and the demo name is unchanged. `POST /api/auth/delete-user` returns 403 and the demo member is still there.
- **Another visitor.** A second browser signs in to the demo. `/api/auth/list-sessions`, `/api/auth/revoke-other-sessions` and `/api/auth/revoke-sessions` answer 403 and both sessions remain. `POST /api/auth/send-verification-email` answers 403.
- **Sign-out.** `POST /api/auth/sign-out` still answers 200.

## Gotchas

- The server allows only `DEMO_AUTH_PATHS` in `lib/auth.ts` (session read, sign-in, sign-out, Stripe webhook) and answers 403 to every other auth endpoint.
- A visitor can still vote and save events. Neither stores anything personal.
- `/email-verification?email=...` still shows **Resend** in demo mode. The server refuses it, so the button only shows an error.
- `/email-verification/confirm` sends a demo visitor to `/login`. Not driven.
- The demo login depends on `/sign-in/email`, so that path must stay open on the server.

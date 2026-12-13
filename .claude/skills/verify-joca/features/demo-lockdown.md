# Demo lockdown

The public demo takes no personal details. Its forms stay visible but cannot be sent.

## Sub-features

- `LOCK-1` sign-up button disabled, Enter does nothing, server answers 403
- `LOCK-2` password sign-in button disabled, **Try the demo** enabled
- `LOCK-3` account buttons disabled, profile change and account deletion answer 403

## How to get to it (user POV)

Open **Sign up** or **Log in**, or use the demo and open **Account**.

## Driving it with Playwright (drive.mjs)

Preconditions: demo mode (`instance.mjs up`). Command: `drive.mjs demo-lockdown`.

- **Sign-up.** Open `/signup`. The note shows and **Create Account** is disabled. Press Enter in Email. No `POST /api/auth/` request is sent.
- **Direct request.** `POST /api/auth/sign-up/email` from the page returns 403 and no user row appears.
- **Sign-in.** On `/login`, **Sign In** is disabled and **Try the demo** is enabled.
- **Account.** After the demo login, the three account buttons are disabled. `POST /api/auth/update-user` returns 403 and the demo name is unchanged. `POST /api/auth/delete-user` returns 403 and the demo member is still there.

## Gotchas

- Server refusal covers `/sign-up/email`, `/update-user` and `/delete-user`. Password change needs a password no visitor has.
- A visitor can still vote and save events. Neither stores anything personal.
- `/email-verification?email=...` still offers **Resend** in demo mode. It mails only an existing unverified account. Read from source, not driven.
- The demo login depends on `/sign-in/email`, so that path must stay open on the server.

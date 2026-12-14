# Security headers

Nothing can put the site in a frame, and browsers do not guess content types.

## Sub-features

- `HEAD-1` pages, API routes and images send the four headers
- `HEAD-2` another origin cannot frame the sign-in page

## How to get to it (user POV)

Open any page. The headers are set in `joca-app/next.config.ts`.

## Driving it with Playwright (drive.mjs)

Preconditions: demo mode. Command: `drive.mjs security-headers`.

- **Headers.** Request `/`, `/login`, `/events`, `/api/auth/get-session` and an image. Each sends `X-Frame-Options`, `Content-Security-Policy: frame-ancestors 'none'`, `X-Content-Type-Options` and `Referrer-Policy`.
- **Framing.** From `127.0.0.1`, frame the `localhost` sign-in page. The frame shows no **Try the demo** button.

## Gotchas

- `Strict-Transport-Security` comes from Vercel, not from the app, so a local run cannot show it.
- There is no policy for scripts or styles.
- The console errors on the `127.0.0.1` page are expected. Its auth calls go to `localhost`.

# Security headers

Nothing can put the site in a frame, and browsers do not guess content types.

## Sub-features

- `HEAD-1` pages, API routes and images send the four headers
- `HEAD-2` another origin cannot frame the sign-in page

## How to get to it (user POV)

Open any page. The headers are set in `joca-app/next.config.ts`.

## Driving it with Playwright (drive.mjs)

Command: `drive.mjs security-headers` (demo mode).

## Gotchas

- The console errors on the `127.0.0.1` page are expected. Its auth calls go to `localhost`.

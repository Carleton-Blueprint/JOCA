# Signup

A visitor registers for a membership and must verify their email before signing in.

## Sub-features

- `REG-1` form creates a pending, unverified user
- `REG-2` unverified sign-in is refused
- `REG-3` the emailed link asks for the sign-up password, then verifies and leads to `/pending`
- `REG-4` `/pending` says whether the application is in review or rejected
- `REG-5` someone else signing up with your address cannot get an account that you then verify
- `REG-6` signing up again replaces only an untouched unverified account

## How to get to it (user POV)

Choose **Sign up** in the header.

## Driving it with Playwright (drive.mjs)

Commands (site mode): `drive.mjs signup`, `drive.mjs signup-takeover` for `REG-3` and `REG-5`, and `drive.mjs signup-again` for `REG-6`. The rejected state of `REG-4` is in `drive.mjs applications`.

## Gotchas

- A 403 in the browser console on an unverified sign-in is the expected refusal.
- A second sign-up for a kept account shows the same success page as a new one.
- Arriving from a refused sign-in, the verification page greets "Hello ,".
- Not driven: a link sent by a refused sign-in (it returns to `/`, not `/pending`), an expired link, and field errors such as "Passwords don't match".

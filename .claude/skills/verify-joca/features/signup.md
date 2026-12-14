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

Preconditions: site mode (`instance.mjs up site`). Command: `drive.mjs signup`.

- **Register.** Fill First Name, Last Name, Email, Phone Number, both password fields, pick the **General Membership** radio, click **Create Account**. `/email-verification` shows the heading "Email Verification".
- **Check the row.** `emailVerified` is false, `membershipStatus` is `pending_approval`, `requestedPlan` is `general-membership`.
- **Try to sign in.** Fill `/login` and click **Sign In**. You land on `/email-verification` and `/api/auth/get-session` has no user.
- **Ask again.** Click **Resend Verification Email**. A toast says it failed, not that it was sent.

Command: `drive.mjs signup-takeover` (`REG-3`, `REG-5`).

- **Two sign-ups, one address.** The second replaces the first. Open the link and type the first password. The page says it doesn't match, the row stays unverified and the second password cannot sign in.
- **Take it back.** Sign up again, open the link, type your password. You land on `/pending` and the other password gets a 401.

Command: `drive.mjs signup-again` (`REG-6`). A rejected, approved or billed account survives a second sign-up.

## Gotchas

- A 403 in the browser console on that sign-in is the expected refusal.
- The app refuses a fourth sign-up or sign-in until 10 quiet seconds have passed since the last one, however far apart the first three were. `signUp` and `signIn` in `drive.mjs` wait their turn. A 429 in a journey log means a new step skipped the pacing.
- No email arrives. The Resend key is a dummy, so the send fails. Sign-up and sign-in only log it; the resend button shows an error.
- A link sent by a refused sign-in returns to `/`, not `/pending`. Not driven.
- An expired link skips the password page and returns to its callback with `?error=`. Not driven.
- A second sign-up for a kept account shows the same success page as a new one.
- The link opens `/email-verification/confirm`. A link for an address that is already verified skips it.
- `REG-3` and `REG-4` are not in `signup`. `verifiedApplicant(t)` proves the link with one signed by this run's secret, and `applications` proves the rejected card. Whether the mail reaches a person's inbox stays unverified.
- Approval and payment are in [payment](payment.md).
- A refused staff notification is not shown to the applicant. `server.log` records it, which `applications` checks.
- Arriving from a refused sign-in, the verification page greets "Hello ,".
- Field errors such as "Passwords don't match" are not driven.

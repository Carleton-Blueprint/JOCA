# JOCA feature map

## Baseline preconditions

- `node .claude/skills/verify-joca/helpers/instance.mjs up` printed READY, and `doctor` is all `ok`.

## Driving conventions

- Run a journey with `node .claude/skills/verify-joca/helpers/drive.mjs <journey>`.
- Start from a URL or header link a user has, then act through roles and labels.
- In demo mode, sign in with `demoLogin(t)`. In site and services modes, use `verifiedApplicant(t)` to make a member, `staffSignIn(t)` for staff and `signIn(t, email)` for anyone else, because no email reaches the harness.

- The app allows 100 requests to one auth path per client address until a quiet minute passes. The runner gives each journey's browser its own address. A 429 in a log means a journey used up its own.

## Proof and skip reporting

- Report each journey as PASS or FAIL with its evidence path.
- Name every sub-feature you skipped and why.
- A journey that lacks a precondition fails. Do not loosen its checks.

## Feature entry contract

Each feature file has an H1, one paragraph, and these H2s in order: `Sub-features`, `How to get to it (user POV)`, `Driving it with Playwright (drive.mjs)`, `Gotchas`.

## Features

- [demo-login](demo-login.md) - one-click demo member, banner, hidden contact details
- [demo-lockdown](demo-lockdown.md) - the shared demo account cannot be changed or snooped on
- [login-redirect](login-redirect.md) - the `?redirect=` parameter stays on the app
- [events](events.md) - event list, search, categories, details
- [elections](elections.md) - ballot list, search, voting
- [signup](signup.md) - registration and the email verification wall
- [staff-admin](staff-admin.md) - member search and account deletion
- [applications](applications.md) - reject, delete, approve and e-Transfer confirmation
- [payment](payment.md) - approval email, Stripe Checkout, activation, first vote
- [security-headers](security-headers.md) - framing and content type headers

Not mapped yet: home page, `/account` (beyond the demo lockdown and deletion), `/payment/cancel`, the billing portal, about page, theme toggle. The app has no forgot or reset password.

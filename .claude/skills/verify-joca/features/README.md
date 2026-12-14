# JOCA feature map

## Proof and skip reporting

- Report each journey as PASS or FAIL with its evidence path.
- Name every sub-feature you skipped and why.
- A journey that lacks a precondition fails. Do not loosen its checks.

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

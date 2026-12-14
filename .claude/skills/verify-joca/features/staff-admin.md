# Staff admin

Association staff find members and permanently delete accounts.

## Sub-features

- `ADM-1` signed-out visitors are sent to `/login`
- `ADM-2` the applications list holds verified applicants only
- `ADM-3` member search
- `ADM-4` delete an account and see it confirmed
- `ADM-5` staff cards show Ottawa time in every browser, without a hydration error

## How to get to it (user POV)

Sign in as a staff email, open the account menu, choose **Applications**, then **Manage members**.

## Driving it with Playwright (drive.mjs)

Commands (site mode): `drive.mjs staff-admin`, and `drive.mjs admin-dates` for `ADM-5`.

## Gotchas

- The applicant has no Stripe ids, so Stripe cleanup is not exercised.
- A signed-in non-staff member is not driven, only a signed-out visitor.
- Also not driven: **Show more** after nine cards, the block on deleting yourself or other staff, and the **Members** menu item.

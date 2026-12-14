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

Preconditions: site mode. `staffSignIn(t)` signs up `staff@example.com` once, verifies it and signs in. Command: `drive.mjs staff-admin`.

- **Signed out.** Open `/admin/members`. The URL becomes `/login`.
- **Make a target.** Sign up a new applicant through `/signup`, then sign in as staff.
- **Applications.** Account menu, **Applications**. Once staff's own pending application shows, the unverified applicant is not listed.
- **Search.** Choose **Manage members**, fill `getByLabel("Search by name or email")`, click **Search**. "Showing 1 of 1 member matching".
- **Delete.** Click **Delete account**, then **Yes, delete permanently**. The list shows "No members matched that search.", a toast says the account was deleted and the `user` row is gone.

Command: `drive.mjs admin-dates` (`ADM-5`). It opens **Applications** and **Members** in three locale and timezone pairs.

## Gotchas

- Success messages are toasts, because revalidation removes the card. A toast lasts about 4 seconds.
- The applicant has no Stripe ids, so Stripe cleanup is not exercised. A failed cleanup keeps the account and shows an error on the card.
- Search returns at most 50 members, newest first.
- Only the signed-out redirect is proven for non-staff. A signed-in non-staff member is sent to `/`, which is not driven.
- Also not driven: **Show more** after nine cards, the block on deleting yourself or other staff, and the **Members** menu item.
- Acting on applications is in [applications](applications.md).

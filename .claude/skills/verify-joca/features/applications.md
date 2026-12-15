# Applications

Association staff act on verified applicants and see each result confirmed.

## Sub-features

- `APP-1` reject an application
- `APP-2` delete an applicant
- `APP-3` confirm an Interac e-Transfer
- `APP-4` a failed approval leaves the application pending
- `APP-5` a successful approval (approval test, or [payment](payment.md) against real Stripe)
- `APP-6` the bell count follows each action
- `APP-7` buttons stay inside their cards at 1280, 768 and 390px
- `APP-8` a refused staff notification is logged
- `APP-9` a member can still delete their own account
- `APP-10` reopen a rejected application
- `APP-11` change an unpaid member's plan (approval test and `membership`)

## How to get to it (user POV)

Sign in as a staff email, open the account menu, choose **Applications**.

## Driving it with Playwright (drive.mjs)

Command: `drive.mjs applications` (site mode). `APP-5` and `APP-11` need the approval test or `drive.mjs membership`.

## Gotchas

- Approving from the emailed link (`/admin/approve-membership`) is not driven.
- The approval test confirms an e-Transfer with a Checkout session open but does not assert that it was closed.
- A card payment that lands after an e-Transfer is meant to be cancelled. Nothing covers that.
- The sent-email wording of the rejection and e-Transfer toasts needs a working Resend key.

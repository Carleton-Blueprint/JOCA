# Payment

An approved applicant gets a payment link, pays in Stripe and becomes a member who can vote.

## Sub-features

- `PAY-1` approval emails a Stripe link that fits a 640px screen
- `PAY-2` `/payment` offers card payment
- `PAY-3` after Checkout the success page reads "Payment Pending" until the webhook arrives
- `PAY-4` the webhook activates the subscription and the page reads "Payment Successful!"
- `PAY-5` the new member can vote, and `/payment` and `/pending` lead to the success page
- `PAY-6` the pending success page updates on its own when the payment lands
- `PAY-7` a paid member cannot start a checkout, and Stripe is not written to

## How to get to it (user POV)

Sign up, verify, and wait for staff to approve. Then use the link in the email, or sign in and open the payment page from the bell.

## Driving it with Playwright (drive.mjs)

Commands: `drive.mjs membership` (services mode), and `drive.mjs payment-pending` for `PAY-6` (site mode). `PAY-7` is in the approval test.

## Gotchas

- Any webhook registered on the Stripe test account, including the live demo's, also receives these events. The ids in them exist only in the throwaway database.
- The evidence screenshots show the real footer contacts. Hide the footer before copying any into the repo, with `footer:not([role=dialog] footer)` so dialog buttons stay.
- `/payment/cancel`, the billing portal and e-Transfer are not driven here. e-Transfer is in [applications](applications.md).

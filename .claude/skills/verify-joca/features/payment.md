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

Preconditions: services mode (`instance.mjs up services`). Command: `drive.mjs membership`.

- **Apply.** `verifiedApplicant(t)` with a `delivered+...@resend.dev` address.
- **Approve.** `staffSignIn(t)`, **Approve** twice. The toast says payment options were emailed. The row has a Stripe customer.
- **Change plan.** Pick Family Membership and click **Change plan**. The row shows the new plan and only the new Checkout session stays open.
- **Email.** Fetch it back from Resend and render it at 640px. Nothing is wider than the screen.
- **Pay.** Sign in as the applicant, open `/payment`, click **Pay with card**, use card 4242 4242 4242 4242.
- **Activate.** Read the `checkout.session.completed` event from Stripe, sign it with this run's webhook secret and post it to `/api/auth/stripe/webhook`. The subscription row turns active.
- **Vote.** Vote on "Youth Committee Chair" and check the row.

Command: `drive.mjs payment-pending` (`PAY-6`, site mode). `PAY-7` is in the approval test.

## Gotchas

- The card form is inside the frame whose URL contains `elements-inner-habanero`. If Stripe changes Checkout, this is the step that breaks.
- Stripe cannot call localhost, so its own webhook delivery is not proven. Any webhook registered on the test account, including the live demo's, also receives these events. The ids in them exist only in the throwaway database.
- The journey deletes the Stripe customer it made, even when it fails.
- The evidence screenshots show the real footer contacts. Hide the footer before copying any into the repo, with `footer:not([role=dialog] footer)` so dialog buttons stay.
- The pending page checks 15 times, two seconds apart, then tells the member not to pay again.
- `/payment/cancel`, the billing portal and e-Transfer are not driven here. e-Transfer is in [applications](applications.md).

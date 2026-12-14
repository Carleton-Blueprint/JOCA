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

Preconditions: site mode. The launcher sets `JOCA_ETRANSFER_EMAIL`, which shows the e-Transfer button. Command: `drive.mjs applications`.

- **Make applicants.** Three `verifiedApplicant(t)` calls, then `staffSignIn(t)`.
- **Reject.** On the first applicant's card click **Reject** twice (card, then dialog). The card moves under **Rejected** and a toast says it was rejected but the email did not send (the Resend key is a dummy).
- **Delete.** On the second applicant's card click **Delete account**, then **Yes, delete permanently**. The card leaves and a toast says it was deleted.
- **Failed approval.** On the third applicant's card click **Approve** twice. An error shows. After a reload the **Approve** button is still there.
- **Reopen.** The rejected applicant stays listed under **Rejected**. **Reopen application** returns them to review, and the journey rejects them again. Changing an approved member's plan needs real Stripe, so the `membership` journey covers it.
- **e-Transfer.** The journey writes `approved` to the throwaway database, reloads and clicks **Mark Interac e-Transfer received**. The card leaves and a toast confirms activation and says the email did not send.
- **Bell.** After the rejection and at the end it matches the number of applications waiting in the database, which includes staff's own.
- **Check the rows.** Rejected, gone and an active subscription.
- **Rejected member.** Sign in as them and open `/pending`. It says "Application not approved". Then delete the account from `/account` with the password. `/goodbye` shows and the row is gone.
- **Staff notification.** Resend refuses the dummy key, so `server.log` has "Failed to notify JOCA" for each verified applicant.

## Gotchas

- A card is `[data-slot="card"]` filtered by the applicant's email. All applicants are named Vera Fyer.
- Approval cannot succeed in the browser with the dummy Stripe key. Run the approval test in [SKILL.md](../SKILL.md) for `APP-5`.
- Approving from the emailed link (`/admin/approve-membership`) is not driven.
- The approval test confirms an e-Transfer with a Checkout session open but does not assert that it was closed.
- A card payment that lands after an e-Transfer is meant to be cancelled. Nothing covers that.
- `bun test ./.claude/skills/verify-joca/helpers/no-resend.test.ts` covers approval without Resend. See [SKILL.md](../SKILL.md).
- Card dates are covered in [staff-admin](staff-admin.md).
- The sent-email wording of those two toasts needs a working Resend key. The approval test covers `emailSent`.

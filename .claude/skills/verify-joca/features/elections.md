# Elections

A member with an active subscription browses ballots and votes once in each.

## Sub-features

- `VOTE-1` signed-out visitors are turned away
- `VOTE-2` search and category filter
- `VOTE-3` vote with confirmation, stored once
- `VOTE-4` voted state survives reload
- `VOTE-5` a second tab that still offers the ballot cannot add a vote

## How to get to it (user POV)

Sign in, then choose **Elections** in the header. The link is hidden when signed out.

## Driving it with Playwright (drive.mjs)

Preconditions: demo mode. Command: `drive.mjs elections`.

- **Signed out.** Open `/elections`. "Not logged in" appears.
- **Sign in.** Use the demo login. One **View details & Vote** button per `election` row.
- **Search and filter.** Search `youth`, then clear and click **Referendum**. Each leaves one card. Choose **All** before voting.
- **Vote.** On "Youth Committee Chair" click **View details & Vote**, pick Riley Demoson, click **Vote**, then **Submit Vote**. A "Vote submitted successfully" toast appears and the card button reads **Vote submitted**, disabled.
- **Check the row.** The joined `vote` row names that election and candidate.
- **Second tab.** Open `/elections` in another tab before voting. After the vote, submit there too. The toast says "You have already voted in this election." and the database still has one vote.
- **Reload.** The button stays disabled.

## Gotchas

- A card is `getByTestId("elections-content").locator("> div").filter({ hasText: title })`.
- The demo login clears votes, so it gives a clean ballot without a restart.
- A production build hides the message of anything a server action throws. `voteForCandidate` returns its refusals as `{ error }` for that reason. A toast reading `Minified React error #441` means a refusal is thrown again.
- The demo login lands on `/elections`, so the header link is not driven.
- Closed or upcoming voting windows and unpaid members are not driven. The seed has neither.

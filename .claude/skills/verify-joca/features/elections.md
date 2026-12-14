# Elections

A member with an active subscription browses ballots and votes once in each.

## Sub-features

- `VOTE-1` signed-out visitors are turned away
- `VOTE-2` search and category filter
- `VOTE-3` vote with confirmation, stored once
- `VOTE-4` voted state survives reload
- `VOTE-5` a second tab that still offers the ballot cannot add a vote
- `VOTE-6` a candidate removed mid-vote gives a message to reload, and no vote

## How to get to it (user POV)

Sign in, then choose **Elections** in the header. The link is hidden when signed out.

## Driving it with Playwright (drive.mjs)

Commands (demo mode): `drive.mjs elections`, and `drive.mjs vote-stale-ballot` for `VOTE-6`.

## Gotchas

- The demo login lands on `/elections`, so the header link is not driven.
- Closed or upcoming voting windows and unpaid members are not driven. The seed has neither.

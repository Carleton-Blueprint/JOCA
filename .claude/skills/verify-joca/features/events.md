# Events

Anyone can browse events, search them, filter by category, save them and open the details.

## Sub-features

- `EVT-1` list with images
- `EVT-2` text search over title, location and description, and empty state
- `EVT-3` category filter
- `EVT-4` details dialog
- `EVT-5` save, show saved, unsave
- `EVT-6` time and location are spaced apart
- `EVT-7` every browser locale shows the date the server rendered, without a hydration error

## How to get to it (user POV)

Choose **Events** in the header.

## Driving it with Playwright (drive.mjs)

Commands: `drive.mjs events` (demo or site mode, signed out), and `drive.mjs date-hydration` for `EVT-7`.

## Gotchas

- The list is cached (`cacheLife` in `lib/content.ts`), so a row you change during a run is not shown at once.

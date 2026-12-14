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

Preconditions: baseline only, signed out. Command: `drive.mjs events`.

- **Open the list.** Click the header link **Events**. The count of **View details** buttons equals the `event` row count and every image decodes.
- **Save.** Click **Save** on Summer Family Picnic. It reads **Saved**. Reload and click the **Saved** filter. Only that card shows. Click **Saved** on the card. "No saved events" appears. Choose **All** before going on, or the Saved filter stays on.
- **Search.** Fill `getByLabel("Search events")` with `picnic`. One card remains, Summer Family Picnic.
- **Filter.** Clear search, click **Education**. The count equals the database's Education count.
- **Empty state.** Search `zzzz`. "No events found" appears.
- **Details.** Clear, click **All**, open the first **View details**. A dialog with "Location:" appears. Escape closes it.

Command: `drive.mjs date-hydration` (`EVT-7`, demo and site modes). It opens `/events` in en-CA, en-US and fr-CA browsers.

## Gotchas

- Saved events live in the browser's `localStorage`, not the account. Another browser starts empty.
- The filter and the card button are both named **Saved**. The filter is the one with `aria-pressed`.
- The list is cached (`"use cache"`, `cacheLife("hours")`), so a changed row is not shown at once. `down` deletes the database and `up` seeds a new one.
- Past events stay listed.

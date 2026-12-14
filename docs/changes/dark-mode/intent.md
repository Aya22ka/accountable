# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section.

## Constraints

- Light mode stays the default, and the app remembers the choice.
- Light mode looks exactly as it does today, apart from the toggle.
- Colors stay in one place, as tokens, with no scattered overrides.
- Text in dark mode meets the same contrast rules as spec.md.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.
- The choice is remembered in this browser, in local storage, so there's no backend or database change. Clearing the browser's data puts it back to light.
- Dark mode follows the brand skill: a `#04232E` page, black panels and cards, and Sea Mist `#CDD8DB` text. Sea Green and Marigold are lightened where they're used as text.
- Midnight would almost disappear on the dark page, so in dark mode it swaps to Sea Mist: Won becomes a Sea Mist block with Midnight text, the reverse of light mode, and the revenue line and the deals-won bars turn Sea Mist. Every other stage keeps its brand color.

## Design first

A dark version of the chosen design is added to `docs/mockups/` and approved by the project owner before dark mode is built. Dark mode is then built to that mockup and compared with it, as light mode is with `4-chosen-design.html`.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.

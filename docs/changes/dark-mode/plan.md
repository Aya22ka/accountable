# Plan: dark mode

Builds what `docs/changes/dark-mode/intent.md` asks for, as `docs/spec.md` now describes it: N7, N8, Q5, decision 8, the color tokens and `docs/mockups/5-dark-mode.html`. Work starts once the project owner has approved that mockup.

## Files that change

### Frontend

| File | Change |
|---|---|
| `frontend/index.html` | A short inline script in `<head>`, before the module script, reads `accountable-theme` from local storage and sets `data-theme="dark"` on `<html>`. Anything else, or storage that can't be read, leaves light. |
| `frontend/src/styles.css` | New tokens, with today's values for light: `on-fill`, `won-fill`, `won-ink`, `rule`, `scrim`, and the shadows `dialog`, `popover`, `tooltip` and `lift`. A `:root[data-theme="dark"]` block gives the dark value of every token that changes, from the spec's table, plus `color-scheme: dark`. In dark mode the shadow tokens carry the 1px Rule edge. `.btn-primary` uses `on-fill`, and the `link` utility uses `rule`. A dark-only block sets Sonner's own color variables to Panel, Ink and Rule. |
| `frontend/src/lib/theme.ts` (new) | Reads and writes the choice in local storage, inside `try`, so a browser that blocks storage stays in light with no console error. Sets or clears the attribute on `<html>`. A `useTheme` hook gives the current mode and a toggle. |
| `frontend/src/components/Shell.tsx` | The toggle: a 36px icon button after the date, a moon labeled "Switch to dark mode" or a sun labeled "Switch to light mode", with the label as its tooltip and accessible name. The active section pill gets `text-on-fill`. The `Toaster` is given the current mode. |
| `frontend/src/components/Icon.tsx` | `moon` and `sun`, drawn as in the mockup. |
| `frontend/src/components/Chip.tsx` | `text-ink` on Sea Green, Marigold and Coral becomes `text-on-fill`. The Midnight chip becomes `bg-won-fill text-won-ink`. |
| `frontend/src/crm/board/Column.tsx` | The same for the column headers. The drop slot, `bg-sea-mist/50`, becomes `bg-rule/50`. |
| `frontend/src/crm/Timeline.tsx` | The activity type dots use `text-on-fill`. |
| `frontend/src/crm/charts/stageColors.ts` | Ink on the bright stages is `on-fill`, Won is `won-fill` and `won-ink`, and `#ffffff` becomes `var(--color-white)`. The funnel and the pipeline band follow from this. |
| `frontend/src/crm/charts/RevenueChart.tsx` | Month labels use `on-fill`. A money label uses `on-fill` when the fill reaches it and `ink` when it doesn't. The end dot's ring is the panel color, not `#fff`. |
| `frontend/src/crm/charts/geometry.ts` | A small pure function that says whether a money label sits on the fill, given the chart's height, the axis top and the last month's revenue. |
| `frontend/src/crm/charts/SalesFunnel.tsx` | The leader lines use `rule`. |
| `frontend/src/crm/pages/Dashboard.tsx` | The two scrollbars use `rule`. |
| `frontend/src/crm/pages/Contacts.tsx` | The selected status filter uses `text-on-fill`. |
| `frontend/src/components/ConfirmDelete.tsx`, `FormDialog.tsx` | `bg-ink/40` becomes `bg-scrim`, and the shadow comes from the `dialog` token. |
| `frontend/src/components/RecordPicker.tsx`, `crm/charts/ChartTooltip.tsx`, `crm/board/DealCard.tsx` | Their shadows come from the `popover`, `tooltip` and `lift` tokens. |

`DealsWonChart.tsx`, `PipelineBand.tsx`, `DataTable.tsx` and the other screens need no edit: they already use Ink, Page, Panel, Grid and Soft bar, which change by themselves.

### Tests

| File | Change |
|---|---|
| `frontend/src/colors.test.ts` (new) | No color values outside `styles.css`. |
| `frontend/src/styles.test.ts` (new) | The spec's contrast pairs, in both modes, read from `styles.css`. |
| `frontend/src/lib/theme.test.tsx` (new) | Reading, writing and toggling the mode. |
| `frontend/src/components/Shell.test.tsx` (new) | The toggle's label, icon and effect. |
| `frontend/src/crm/charts/geometry.test.ts` | Cases for the on-fill check. |
| `e2e/theme.spec.ts` (new) | The toggle, remembering, no flash, and contrast on every screen in both modes. |
| `e2e/pipeline.spec.ts` | The stage header colors in dark mode too. |
| `e2e/helpers.ts` | A contrast helper for the theme spec. |

### Docs

| File | Change |
|---|---|
| `docs/spec.md` | Rule's use also covers the pipeline's drop slot. The architecture tree gets `lib/theme.ts`. Testing names the two new unit tests. Anything else the build settles differently from the spec is written back here. |
| `docs/STATUS.md` | What was built and how it was checked. |
| `docs/changes/dark-mode/` | `light-before-*.png`, `light-*.png` and `dark-*.png` for the dashboard and the pipeline. |

No backend file, no migration and no new package.

## Order of work

Each phase ends with `npm run check:quick` passing, and is committed on its own.

### Phase 0: before anything changes

1. The project owner approves `docs/mockups/5-dark-mode.html`.
2. Seed the sample data and take screenshots of the dashboard and the pipeline at 1440 by 900 and 1280 by 720, with reduced motion set, so the revenue line has finished drawing. Save the two at 1440 by 900 as `light-before-dashboard.png` and `light-before-pipeline.png` in the change folder. They're the proof that light mode doesn't change.

### Phase 1: tokens, with light mode unchanged

1. Add the new tokens to `styles.css`, each with the exact light value it replaces.
2. Move every component listed above onto them: text on fills, Won, Rule, the scrim and the shadows.
3. Add `colors.test.ts`, so no color can come back outside `styles.css`.
4. Take the same screenshots as in Phase 0 and compare them pixel for pixel. Any difference is a bug in this phase.

At the end of this phase the app looks exactly as before, and every color is a token.

### Phase 2: dark values

1. Add the `:root[data-theme="dark"]` block, the dark shadows with their edge, and `color-scheme: dark`.
2. Give the revenue chart's money labels the on-fill check, through `geometry.ts`.
3. Add the dark-only Sonner variables.
4. Add `styles.test.ts` with every contrast pair in the spec, in both modes.
5. Setting the attribute by hand in the browser now shows dark mode. Compare it with the mockup.

### Phase 3: the toggle and remembering

1. Add `moon` and `sun` to `Icon.tsx`.
2. Write `lib/theme.ts` and its test.
3. Put the toggle in `Shell.tsx`, pass the mode to the `Toaster`, and add `Shell.test.tsx`.
4. Add the inline script to `index.html`.

### Phase 4: proof and docs

1. Write `e2e/theme.spec.ts`, and add the dark case to `e2e/pipeline.spec.ts`.
2. Check by hand: every section, record page, dialog, picker, tooltip, message, drag and empty state, in both modes, at both sizes, with no console errors, compared with Mockup 5. Include an emptied database, a restart and the app started offline.
3. Save `light-dashboard.png`, `light-pipeline.png`, `dark-dashboard.png` and `dark-pipeline.png` in the change folder, at 1440 by 900.
4. Bring `docs/spec.md` in line with what was built, and update `docs/STATUS.md`.
5. `npm run check` passes.

## Risks

| Risk | What would go wrong | How the plan handles it |
|---|---|---|
| Text on a bright fill reads Ink | Ink becomes Sea Mist in dark mode, and Sea Mist on Sea Green is 1.30:1. Today's code relies on Ink for this in eight files, some by inheritance, such as the nav pill. | Phase 1 moves every one to `on-fill`. The e2e contrast walk catches any that are missed, including inherited ones. |
| Light mode shifts | A token with a slightly different value, or a shadow rewritten in another form, changes light mode, which the intent forbids. | Phase 1 changes no values, and the pixel comparison against Phase 0 proves it. The only expected difference is the toggle, which arrives in Phase 3. |
| A flash of light on load | If React set the mode, a dark page would paint light first. | The inline script sets the attribute before the first paint. The e2e test holds back `main.tsx` and checks the page is already dark. |
| The dark block loses to `:root` | Tailwind 4 writes `@theme` values on `:root`. A bare `[data-theme="dark"]` selector has the same weight and could lose on order. | Use `:root[data-theme="dark"]`, and don't use `@theme inline`, which would bake the light values into the utilities. |
| Blocked local storage | Chrome throws when site data is blocked, which would put an error in the console (Q2) or stop the app. | Every storage call sits inside `try`, and the inline script falls back to light. A unit test covers the throw. |
| Sonner's own styles | Sonner draws its messages with its own colors, so in dark mode they would show its grey border and near-white text. Its light colors are today's, and must stay. | A dark-only block sets Sonner's variables to Panel, Ink and Rule. Light is left alone. |
| Shadows vanish in the dark | Dialogs and the picker list would blend into the dark page. | The dark shadow tokens carry the 1px Rule edge from the spec. Checked by hand against the mockup. |
| The revenue chart's labels | The fill's height changes with the data, so a label on the fill in one month is above it in another. | The check works from the data, not from fixed positions, and has unit cases for both, and for a fill that reaches the top. |
| Screenshots differ with the date | The sample data is dated from today, so Phase 0 and Phase 1 screenshots taken on different days won't match. | Take both on the same day, or reseed with a fixed date as `docs/STATUS.md` describes for the mockup comparison. |
| Other open tabs | A second tab keeps its mode until it reloads. | Accepted. N8 asks for the choice to survive a new tab, which it does, not for open tabs to follow live. |
| Coverage | New code without tests could take the frontend under 80%. | Each new file comes with its unit test, in the same phase. |

## Proof

### Unit tests (Vitest)

- **`colors.test.ts`:** no file in `frontend/src` other than `styles.css` contains a hex color, `rgb()` or `rgba()`. This makes "colors stay in one place" a check rather than a promise.
- **`styles.test.ts`:** reads both modes' values from `styles.css` and checks the spec's pairs: Ink and Muted ink on Page, Panel and Late tint at 4.5:1 or more, On fill on Sea Green, Marigold and Coral, Won ink on Won fill, Sea Green text and Marigold text on Page and Panel, white on the two small chip colors, and Information on Page at 3:1 or more for focus rings.
- **`lib/theme.test.tsx`:**
  - Light when nothing is stored, when the value is unknown, and when storage throws.
  - Dark when `dark` is stored.
  - Toggling sets and clears the attribute and stores the choice.
- **`components/Shell.test.tsx`:**
  - The button is named "Switch to dark mode" in light and "Switch to light mode" in dark.
  - Pressing it switches the mode and the icon.
  - It can be reached and pressed from the keyboard.
- **`crm/charts/geometry.test.ts`:** a money label is on the fill below the last month's revenue and above the fill otherwise, including when the last month is the highest.

### End-to-end tests (Playwright)

- **`e2e/theme.spec.ts`:**
  - **Default:** a new browser opens in light mode, with the toggle labeled "Switch to dark mode".
  - **Toggle:** pressing it turns the page, panels and top bar to the dark tokens straight away, on the dashboard, and the label changes.
  - **Remembered:** after a reload, and in a new tab, the app opens in dark. Switching back to light is also remembered after a reload.
  - **Every section:** in dark mode, each of the five sections, a record page, a form dialog, a delete dialog, the picker list and a message show the dark surfaces.
  - **No flash:** with dark stored and `main.tsx` held back, the page background is already `#04232E` before React starts.
  - **Contrast:** on every screen, and in a dialog, in both modes, every visible text element meets 4.5:1 against the background it sits on. The only exceptions are the agreed white on brand Cerulean and Raspberry, and disabled controls.
  - **Keyboard:** the toggle is reached by Tab, shows the focus ring and works with Enter and Space.
  - **No console errors:** the fixture already fails any test with an error.
- **`e2e/pipeline.spec.ts`:** in dark mode the Won header is Sea Mist with Midnight text, every other stage keeps its color, and a late card uses the dark Late tint.
- **Existing suites:** they run unchanged in light mode, which shows nothing else moved.

### By hand

- Phase 1's pixel comparison of light mode against the Phase 0 screenshots.
- The walk in Phase 4, against Mockup 5, by the agent and then the project owner.
- The four screenshots in the change folder, which meet success criterion 3.

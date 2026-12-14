The MVP is built and its automated tests pass. `docs/spec.md` describes the whole product as it stands today, and `docs/TECH_STACK.md` has the stack. The MVP's intent and the build plan that was followed are in `docs/changes/mvp/`. Stage 6 is complete.

## Dark mode (built, awaiting the project owner)

On the `dark-mode` branch, built to `docs/changes/dark-mode/plan.md`. The intent is in `docs/changes/dark-mode/intent.md`, and `docs/spec.md` describes the product with dark mode (N7, N8, Q5, decision 8). Nothing is committed yet: the commits are the project owner's.

### What was built

- **Tokens:** every color is a token in `frontend/src/styles.css`, with new ones for Ink on fill, Won fill and ink, Rule, Scrim, and the dialog, picker, tooltip and lifted-card shadows. A `:root[data-theme="dark"]` block gives the dark values from the spec, and `color-scheme: dark`. Text on Sea Green, Marigold and Coral moved from Ink to Ink on fill in every place that relied on it, including the nav pill and the Contacts filter, which only inherited it.
- **Toggle:** a moon or sun button after the date in the top bar, labeled "Switch to dark mode" or "Switch to light mode". `lib/theme.ts` reads and writes `accountable-theme` in local storage, and falls back to light, with no error, when the browser blocks storage. Sonner gets the mode, and a dark-only block gives its messages Panel, Ink and a Rule edge.
- **Revenue chart:** a money label is in Ink on fill when the fill reaches its middle, worked out from the last month's revenue in `charts/geometry.ts`.

### Settled differently from the plan, and written back to the spec

- **No flash needed the stylesheet in `index.html`.** The plan's inline script sets the attribute in time, but in the dev server `styles.css` was imported by `main.tsx` and only arrived once every module had loaded, so a dark reload still painted an unstyled white page first. `index.html` now links `styles.css` itself. Light mode was compared pixel for pixel afterwards, and is unchanged.
- **Shadows are used as `shadow-(--shadow-dialog)`.** Tailwind copies a theme shadow into its utility, so `shadow-dialog` would never pick up the dark value.
- **A dragged card gets the dark edge too.** Without it, a black card lifted over black cards disappeared into them. The plan gave every dark shadow the edge, and the spec now says so.
- **A money label counts as on the fill when its middle is.** The mockup used the whole label. They agree on the mockup's figures and on the sample data.

### How it was checked

- **Light mode unchanged:** with the sample data seeded today, screenshots of the dashboard and the pipeline at 1440 by 900 and 1280 by 720, and of every other section, a record page of each kind, the form and delete dialogs, the picker, a chart tooltip and a card being dragged, were compared pixel for pixel before and after. Phases 1 and 2 changed no pixel. From Phase 3 on, the only difference anywhere is a 130 by 14 pixel strip of the top bar, where the date moves left for the toggle.
- **Dark mode against Mockup 5:** the dashboard and the pipeline match apart from the sample data's dates. Dialogs, the picker, tooltips, messages, the drop slot, a dragged card, record pages and the empty states were looked at in dark mode, at both sizes, with no console errors.
- **Restart and an emptied database:** in a real Chrome profile, the app reopened in dark after the servers were stopped and started again, with the database emptied in between. The network couldn't be turned off on this computer, so the offline start rests on the end-to-end fixture, which fails any request that leaves the computer. The change adds none.
- **Tests:** `colors.test.ts`, `styles.test.ts`, `lib/theme.test.tsx`, `components/Shell.test.tsx` and the on-fill cases in `charts/geometry.test.ts`. End to end, `e2e/theme.spec.ts` covers the default, the toggle, remembering after a reload and in a new tab, every section and the floating parts, no flash with `main.tsx` held back, the keyboard, and a contrast walk over every screen and a dialog in both modes. `e2e/pipeline.spec.ts` checks the dark column headers and Late tint. The contrast walk was checked against broken code: with the nav pill, the money labels and the funnel's New label put back on Ink, it fails on each of them at 1.30:1.
- **Screenshots:** `light-before-*.png`, `light-*.png` and `dark-*.png` for the dashboard and the pipeline are in `docs/changes/dark-mode/`.
- **`npm run check` on Windows 11:** every check passes, with all 1,684 tests. The focus ring test in `e2e/quality.spec.ts` now counts the toggle's Tab stop, one press per screen further, and expects the toggle among the controls.
- **Chrome on this computer was stuck at version 122**, from March 2024, because its updater had been left half removed. Headless Chrome 122 calls itself "HeadlessChrome", which failed "the run uses the installed Chrome". It's now 159, from Google's signed installer, and Google's updater runs again. The newer Chrome turned up two test problems, both fixed in the tests:
  - The theme spec compared the whole `outline` shorthand, which Chrome 159 writes in a different order. It now checks the style, width and color one at a time.
  - "a deal dragged back from Won" read the server before the move was saved, and failed once under load. The board shows a move before the server replies, and `waitForLoadState("networkidle")` returns at once when the page was already idle. It now waits for the Won message, then polls the server for the saved stage. It passed 20 times in a row under load.

Still to do: the project owner's own walk through both modes.

## Quality checks

### Improving the harness

`docs/IMPROVE.md` is a short routine for Deploy, after the review fixes and before the merge. It looks back at what went wrong on the change, turns a mistake that happened twice into a rule or a check, removes what's out of date, and improves itself. `AGENTS.md` points to it.

### CI

Every push, to any branch, runs `.github/workflows/ci.yml` on GitHub: gitleaks first, then `npm run check` with the runner's Google Chrome. A failed run uploads Playwright's HTML report, which the end-to-end tests now write to `playwright-report/`. It needs no secrets.

### Hooks

- **Git pre-commit**, with lefthook: formats the staged files and stages the result, then runs ESLint, ruff, `tsc`, ty and gitleaks side by side, in about two seconds. It skips the tests. `npm install` sets it up.
- **Claude Code, at the end of each turn:** runs `npm run check:quick` and sends any failure back to the agent to fix. It blocks once, then lets the agent stop, and skips the run when nothing changed since the last pass.
- **Claude Code, before each tool call:** blocks any change to `.env`.

`docs/spec.md` describes them under Testing, in Hooks.

### The checks

`npm run check` runs Prettier, ESLint, ruff, ty and gitleaks side by side, then `npm test`, and fails if any of them fails. `npm run check:quick` skips the end-to-end and speed tests, and `npm run format` fixes the formatting. The unit tests now fail below 80% coverage. `docs/spec.md` describes the checks under Testing, and the change's intent and plan are in `docs/changes/quality-checks/`.

What the checks found was fixed in the code, with no rule turned off and no line excused:

- **Formatting:** Prettier and ruff reformatted the code, at 120 characters.
- **ESLint:** 18 findings.
  - Five functions were over the complexity limit of 15: the deal, contact and organization forms, the table and the fetch client. They're split into short functions.
  - The board read refs while drawing. Its press handlers now sit on the cards, through one unchanging value, so no card redraws while dragging.
  - The search box no longer sets state in an effect. It keeps its own text, and an effect writes the address into it only when something else changed the address. A version that worked this out while drawing lost typing at full speed, because React Router can draw an older address for a moment.
  - The deal picker's combobox now names its popup.
  - The forms use `useWatch` in place of `watch`.
- **ruff and ty:** 84 findings in the backend.
  - The routes take their clock through `Annotated` dependencies.
  - Inserts and counts go through two typed helpers in `db.py`.
  - The routes return the models they declare.
- **Coverage:** the frontend's unit test coverage went from about 56% to about 98%, with new tests for the pages, the board, the charts, the shell and the dialogs. The backend's was already about 99%.

The work also fixed these existing problems:

- **The pipeline board:** after a card was moved to another column with the arrow keys, the gap showing where it would land stayed in the old column until the next key. Fixed, with a test.
- **On Windows, stopping the app left its servers running.** Windows has no signals, so stopping `npm run dev` from a script, or the end-to-end tests stopping their copy of the app, ended only the one process. The backend and Vite kept running and held their ports, so every later run failed with "Port 5300 is in use". `scripts/setup.mjs` now has `stopTree`, which ends the whole tree on Windows. Pressing Ctrl+C in a window already worked.
- **Removing the copy app's temporary folder could fail on Windows** with EPERM, because a server that was just stopped can hold its files for a moment. The removal now retries for up to a few seconds.
- **The timeline test that reads 525 entries to the end took over 20 seconds on GitHub's runner**, and failed the first CI run. It looked up Show more by its role after every page, which reads the name of every button on the page. It now looks the button up once, and takes about 2 seconds here, down from 5.
- **A test that restarts the copy app could find its port still taken**, as it did once on GitHub's runner. Stopping the copy waited only for `npm run dev`'s own script to exit, and its servers can hold their ports a moment longer. It now also waits for both ports to close.
- **Two unit tests expected `/` in paths**, so they failed on Windows.
- **The end-to-end data helper ran `npm` directly**, which Windows can't do, so `npm run seed` and `npm run empty` were never really tested there.
- **The security test's other app was served through `page.route`.** That turns on Playwright's interception, which in some Chrome versions answers the browser's CORS checks itself, so the test failed for a reason outside the app. It now uses a real local server.
- **The check that Vite never serves `docs/spec.md`** now uses the spec's current title, so it tests something again.

## Docs reorganized for future changes

Each change now has its own folder, `docs/changes/<branch name>/`, with its `intent.md` and `plan.md`. The MVP's are in `docs/changes/mvp/`. `docs/spec.md` describes the whole product and is the authority on it. It now carries the problem statement, who uses Accountable, what isn't in it yet, the stages' usual probabilities and the layout rules, which used to live only in the intent and the plan. `AGENTS.md` says to read the spec first and only the current change's folder, and `docs/REVIEW.md` flags code the spec doesn't describe. No code changed. Two test names still mention "the plan": the `describe` in `frontend/src/layout.test.ts` and a comment in `e2e/stress.spec.ts`.

`npm test` was run on Windows 11 for this change. 9 of 1,363 tests failed: `scripts/test-plan.test.mjs`, one test in `frontend/src/layout.test.ts`, and end-to-end tests that start and stop the app, check the installed Chrome, or open a page from another local address. The same tests fail without the change, plus a tenth that fails only sometimes ("a taken port stops the start"). These are the first Windows results (see "Not yet proven" below). They're still open.

`e2e/security.spec.ts` uses the spec's old title, "Spec: the Accountable MVP", to check that Vite never serves `docs/spec.md`. With the new title that check still passes, but it no longer tests anything. Its marker needs to become "Spec: Accountable", which is a code change, so it's still open.

## Build progress

- **Phase 1, a shell that runs:** done.
- **Phase 2, database, rules and sample data:** done.
- **Phase 3, the API:** done. At the 1,000 contacts, 500 deals and 5,000 activities limit, the dashboard's data arrives in about 22ms against a 200ms limit.
- **Phase 4, tables and forms:** done.
- **Phase 5, record pages and timelines:** done.
- **Phase 6, pipeline:** done. The first board used `@dnd-kit/sortable` and had a 241ms task at the limits, so it now has one draggable and a droppable per column, and slides the cards apart itself. The longest task while dragging into a 240-card column is about 70ms to 180ms, against the project owner's limit of about 250ms. `@dnd-kit/sortable` is gone and the spec says why.
- **Phase 7, dashboard:** done. It was checked against the mockup at both sizes with sample data, an empty database and data at the limits.
- **Phase 8, finish the build:** done.

## Compared with the chosen mockup

The app was compared with `docs/mockups/4-chosen-design.html` using Playwright, at 1440 by 900 and 1280 by 720, with the sample data seeded for the mockup's date of Oct 31, 2026. The Pipeline matches the mockup exactly. The Dashboard's layout, figures and charts match to within a pixel, and its Recent activity list holds different entries, because the mockup's are examples. Organizations, Contacts and Deals aren't in the mockup, and use the same shell, colors and type.

## Review findings

The `mvp` branch was reviewed against `main` using `docs/REVIEW.md`. `npm test` passed at the time (657 tests), so none of these were caught by a test. Each was reproduced on a throwaway copy of the app. All of them are now fixed, with tests.

### Important

1. **Other local pages could reach the data.** Vite's default CORS setting trusts localhost origins, so a page on another local port could read and change every record through `/api`, and download `data/accountable.db` through `/@fs/`. Outside websites were still blocked. (Spec: Security) Fixed: CORS is off in Vite, and it serves only `frontend/` and the packages.
2. **Show more blanked the timeline at 500 entries.** The list asked for a growing `limit`, the API caps `limit` at 500, and the 422 that followed emptied the list. (A5) Fixed: timelines load a page at a time, and a failed Show more keeps what's showing.
3. **Changing the stage overwrote a typed close date.** Moving between open stages cleared it when adding a deal and put back the saved date when editing one. (S1, F8) Fixed.
4. **Deleting the only row on the last page left an empty table with no paging.** The page number stayed in the address, so a refresh didn't help. (T5) Fixed: an address past the end moves to the last page.
5. **Overlapping moves lost their messages.** Only the latest move showed its message, and a failed first move said nothing. (P4, P8) Fixed: the messages run for every move, even after leaving the board.
6. **A failed read showed a blank page with no message.** This covered the dashboard, the tables, the pipeline, the record pages and the timelines. Fixed: each says so and offers Try again. (N6)

### Nits

1. **Bad addresses:** `/deals/abc` and very large ids showed a blank page, a very large id was a 500 from the backend, and an unknown address showed React Router's developer error page with no top bar. (N4, Q2) Fixed.
2. **Invisible save error:** an error on a field the form doesn't show, such as logging an activity on a deal that has since been deleted, showed nothing. Fixed: it shows as a message.
3. **The dashboard's won links used a text search for "won"**, so an open deal called "Wonderland rollout" appeared among the wins. (H2) Fixed: they filter on the stage.
4. **The activity delete dialog didn't name the activity.** (D1) Fixed.
5. **`components/Shell.tsx` imported from `crm/`**, which the plan's layout rules don't allow. Fixed, and a test now enforces the rule.

### Found while testing the same ideas elsewhere

Applying each failure above to other features turned up these, all fixed:

- **A failed read looked like real data:** the Pipeline showed $0 totals and Contacts showed zero counts.
- **Forms hid failed reads:** the contact form offered "No organizations match" and an Add button, the deal form's button did nothing, and a delete dialog stayed on "Checking what's linked" for good.
- **Input the backend couldn't store crashed it with a 500:** text with no valid encoding in any text field, and an activity time at the very start or end of the calendar.
- **The When box dropped the seconds:** an activity logged just now sorted below things that happened moments earlier, and any edit quietly moved its time.
- **A double click sent twice:** in Chrome, an instant double click logged an activity twice, and sent a delete twice, which could leave the dialog open with an error. Saving an organization, contact or deal was already safe.

### What the tests now cover

`backend/tests/test_every_route.py` takes the list of routes from the app, so a new route gets its checks automatically. `e2e/security.spec.ts` goes through the Vite address, because the old security tests only reached the backend. `e2e/failures.spec.ts` runs each failure across every screen it applies to.

That brought `npm test` to 1,291 tests. The new ones were also run against the code as it was before the fixes: 123 backend, 64 frontend and 54 end-to-end tests fail there. The rest pass on both, because they guard behavior that was already right.

## Second review

A second review of the `mvp` branch against `main` using `docs/REVIEW.md` found these, with all 1,291 tests passing. Each was reproduced in Chrome or with a test before the fix, and all are now fixed, with tests.

### Important

1. **A failed refresh said nothing.** A screen only reported a failed read if it had nothing to show, so the dashboard could keep showing $84,500 with $184,500 on the server. A test asserted this on all 11 screens, which is why nothing caught it. (N6) Fixed: the screen keeps what it has, says "Couldn't refresh this, so it may be out of date" and offers Try again.
2. **Two failed moves could leave a card in the wrong place.** Each failure put back a copy of the whole board, and the later copy still held the earlier move. With the backend gone, a card stayed in Won under a message saying it was back, with the wrong board total. Ticks did the same. (P4) Fixed: the board shows what the server has confirmed plus the moves still on their way, and a failed tick puts back only its own follow-up.
3. **The first load could stay blank.** Any good reply cleared the connection message without reading again what had failed, which left no message and no Try again. (N5) Fixed: whichever reply shows the connection is back, what failed is read again.
4. **Ids were reused.** Deleting the newest record freed its id for the next one, so an old address opened a different record. (N4) Fixed: the `0002` migration rebuilds every table so ids are never reused, and `data/accountable.db` picks this up by itself at the next start, keeping every row. Migrations now run in one transaction with foreign keys off, because rebuilding a table with them on deletes linked activities and blanks links.

### Nits

1. **Ticks could flicker back:** two quick ticks read everything again after the first, which brought the second back for a moment. Fixed: it reads once, after the last.
2. **Empty-looking picker:** while its list loaded, the contact form said "No organizations match" and offered Add. Fixed: the form waits, as the deal form does.
3. **Timeline paging:** a change in another window could repeat or skip an entry on Show more. Fixed: each entry shows once, and the timeline reads again if the list moved.
4. **Website checks disagreed:** the browser passed `http:example.com` and the backend refused it. Fixed: both now run the same cases from `shared/website-cases.json`.
5. **Raw SQL:** the check constraint was a SQL string. Fixed: it's a SQLAlchemy expression, and a test now enforces that.

Three smaller points from the same review are fixed too:

- **Stale error:** adding a contact from the deal form filled in the organization but left "Choose an organization" showing.
- **A card moved above itself:** an API call that moved a card across columns with itself as the place left it unplaced, tied with another card. It now goes to the end. The app can't send this.
- **The spec's file tree** now lists `test-plan.mjs`, `test-report.mjs` and `test-servers.mjs`.

`npm test` now runs 1,352 tests.

## Third review

A third review of the `mvp` branch against `main` using `docs/REVIEW.md` found these, with all 1,352 tests passing.

### Important

1. **"Today" froze in an open tab.** The top bar's date and the Late and Overdue chips read the clock once while drawing. A tab left open overnight kept yesterday's date until a full reload, and a deal due yesterday didn't show as late on the Pipeline. Reproduced in Chrome by moving the clock past midnight. (T8, P6) Fixed: `lib/useToday.ts` checks the clock every minute and whenever the window is used again, because timers stop while a laptop sleeps. The dashboard reads its figures again when the day changes, because the backend works them out for one day. The 16 new tests were also run against the code before the fix, and all but the one guarding against needless reads fail there.
2. **The fixes from the first two reviews aren't committed.** `frontend/vite.config.ts` at the last commit has neither `cors: false` nor `fs.allow`, and the `0002` migration isn't tracked, so merging the branch as committed would bring those problems back. Still open: the plan leaves commits to the project owner, and this has to happen before the merge.

### Nits

Both still open:

1. **Clear search also clears the filter:** with a status or stage filter on, it drops the filter as well as the search, though T7 only mentions the search. A test asserts this for the won list, so it's deliberate, but the spec doesn't say so.
2. **SQLite handling outside `db.py`:** `crm/timeline.py` works around SQLite returning union columns as text, and the layout rules in `docs/spec.md` keep SQLite-specific code in `db.py`. It's harmless today.

`npm test` now runs 1,368 tests.

## Running Accountable

This runs on your own computer, and nothing you enter leaves it.

### Install two things, once

1. **Node**, version 24 or later: get the LTS installer from <https://nodejs.org>.
2. **uv**: follow the steps at <https://docs.astral.sh/uv/getting-started/installation/>.

You'll also need Google Chrome, which is the one browser Accountable is tested with.

### Start it

Open a terminal in this folder and run:

```
npm run dev
```

The first time, this downloads what Accountable needs, so it takes a few minutes and needs an internet connection. After that it starts in seconds and works with no connection at all. When it's ready it prints an address:

```
Accountable is running at http://localhost:5173
```

Open that address in Chrome. Keep the terminal window open while you use Accountable.

If it says a port is in use, Accountable is probably already running in another window.

### Stop it

Click on the terminal window and press Ctrl+C.

### Start again from the sample data, or start with your own

Accountable comes with made-up sample data so you can look around.

- `npm run seed` replaces everything with fresh sample data.
- `npm run empty` removes everything, so you can type in your own records.

Both tell you what will be lost and only go ahead if you type `yes`. Both are safe with the app running: refresh the browser to see the result.

### Back up your data

Everything lives in one file, `data/accountable.db`. Copy that file somewhere safe to back it up. There's no undo, and nothing is backed up for you, so if the file is lost or this folder is deleted, your records go with it.

### Not yet proven

Accountable has only been run on a Mac. It's built to work the same on Windows and Linux, but nobody has tried it there yet. Safari and Firefox may work, but only Chrome is checked.

## Running the tests

`npm test` runs the type check and every test: backend, frontend and end-to-end. It takes about two minutes on a 10-core Mac, and ends with a short summary. It keeps going if one part fails, names what failed at the end, and exits with an error. A leftover `.only` in a test also counts as a failure, because it would quietly skip other tests. It uses its own temporary databases, so it never touches your data.

The end-to-end tests run side by side, using a number of workers chosen from your computer's cores and memory, so a smaller computer runs fewer at once and takes longer. To set the number yourself, for example while the computer is busy, run `ACCOUNTABLE_TEST_WORKERS=2 npm test`. The speed tests always run last and alone, so their timings are fair.

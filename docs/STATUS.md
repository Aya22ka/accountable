# Status

The MVP is built: all nine phases of `docs/plan.md` are done and `npm test` passes. What's left is the check by hand
in the plan's Proof section (criterion 10), which a person does.

## Prerequisites

Install these two once:

- [Node.js](https://nodejs.org/) 22 (22.22 or later), 24 or 26, which brings npm. It was built and tested with
  Node 26. React Router needs 22.22 or later, and Vitest doesn't support the odd-numbered versions 23 and 25.
- [uv](https://docs.astral.sh/uv/getting-started/installation/), which fetches Python 3.12 and the backend's packages
  by itself.

## Run

```
npm run dev
```

This installs or updates the dependencies, starts the backend on `127.0.0.1:8000` and the frontend on
`127.0.0.1:5173`, and opens the dashboard in the browser. The first run creates `data/accountable.db` with the sample
data. If uv isn't installed, or port 8000 or 5173 is taken, it says so.

## Data

- `npm run seed` puts the sample data back, replacing what's there.
- `npm run seed -- --empty` empties the database, to start with real records. It asks first; `--yes` skips the
  question. Starting the app on an empty database leaves it empty.
- `npm run seed -- --large` loads 3,000 records of each kind, for trying the app's speed.

## Test

```
npm test
```

This runs the frontend tests (Vitest), the backend tests (pytest) and the end-to-end tests (Playwright, on the
installed Chrome) all at once, in about 30 seconds. Each suite's output appears in one piece when it finishes; a
summary at the end says which passed, and the command exits with an error if any test failed. `scripts/test.mjs`
does this; `npm test -- --serial` runs the suites one after another with their output live.

The end-to-end tests run side by side, six at a time on a machine with 18 or more cores (`ACCOUNTABLE_E2E_WORKERS=1`
runs them one at a time). `e2e/global-setup.ts` starts a backend for each Playwright worker, each on its own
temporary database (ports 8110 and up), and a Vite server on 5180 that sends each worker's requests to its own
backend; the restart test uses 8101. So they never touch `data/accountable.db` and can run while the app is open.
The timing tests (`performance.spec.ts`) run last and on their own, so the other tests don't slow what they
measure; if another end-to-end test fails, they are reported as "did not run". Screenshots of every screen from the
last run are in `test-results/screens/`.

## History

- Moved the brand guide from `docs/BRAND.md` into the `brand` project skill at `.claude/skills/brand/SKILL.md`, which loads for any UI work.
- Firmed up `docs/intent.md` after an interview: rules for what happens to linked records on delete, the stage probabilities, activities linked to both a contact and a deal, winning a deal makes the contact a customer, a range picker on the dashboard, a timeline on organization pages, browser support (Chrome and Edge), scale (a few thousand records) and basic keyboard accessibility.
- Wrote `docs/spec.md`: requirements and design for the MVP, following the brand skill, with nine concerns at the top. All nine proposals were accepted and are recorded as decisions.
- Checked the spec against the intent's problem and open questions, and added four decisions: a "Last activity" column in every table, an "Open follow-ups" panel on record pages, `npm run seed -- --empty` to start with real data, and both servers listening on `127.0.0.1` only.
- Made three mockups of the dashboard and pipeline in `docs/mockups/` (A: Clear ledger, B: Midnight frame, C: Bold tiles), each an HTML file with a Playwright screenshot beside it. Mockup C, Bold tiles, was chosen and is recorded in `docs/spec.md` section 4.6.
- Wrote `docs/plan.md`: the files that change, the order of work in nine phases (0 to 8), the risks and the tests that prove it. No code yet.

## Build progress

Following `docs/plan.md`, phase by phase.

- **Phase 0, scaffold: done.** Root npm workspace and scripts, uv project (Python 3.12), Vite + React + TypeScript frontend with the brand fonts and tokens, FastAPI backend with `GET /api/health`, `scripts/dev.mjs` (checks uv and the ports, starts the backend, then the frontend once the backend answers), and Playwright on the installed Chrome against test ports 8100 and 5180 with a temporary database. `npm test` runs Vitest, pytest and Playwright in turn.
- **Phase 1, database and business rules: done.** The five tables with their checks and indexes (`backend/app/db.py`), and services for organizations, contacts, deals (stage rules, close date on Won or Lost, `furthest_stage`, Won makes the contact a customer, positions and moves), activities, deletes with their impact counts, timelines, last activity, open follow-ups and the dashboard figures. 105 backend tests.
- **Phase 2, sample data and seed commands: done.** `backend/app/seed.py` builds 15 organizations, 45 contacts, 60 deals with matching stage histories, about 150 activities and the follow-ups in spec 4.10, from a fixed random seed with dates relative to today. `npm run seed`, `npm run seed -- --empty` (asks first; `--yes` skips the question) and `npm run seed -- --large`. A missing database file gets the sample data on start; an existing one, even empty, is left alone.
- **Phase 3, API: done.** Every endpoint in spec 4.4 (`backend/app/routers/`), with Pydantic models in `backend/app/schemas.py`. Missing records return 404 and bad input 422, each with a plain message and the field at fault. `POST /api/test/reset` exists only when `ACCOUNTABLE_TEST_MODE=1`. No CORS headers. With 3,000 records of each kind every list, the pipeline and the dashboard answer in under 50 ms. 160 backend tests.
- **Phase 4, frontend shell and shared pieces: done.** Routes for all eight pages, the floating sidebar and page header from mockup C, the skip link, the typed API client and query hooks, money and date formatting, stage colors, badges, form fields, a searchable select, the delete question (which reads the server's impact counts), toasts, and `DataTable` on TanStack Table with search, sort and 50-row pages kept in the URL.
- **Phase 5, organizations, contacts, deals and activities: done.** List pages for each kind (search, sort, 50-row pages, a status filter on contacts, the Late badge and expected revenue on deals, Edit and Delete on every row), record pages with details, related records, open follow-ups and the timeline (25 at a time with "Show more"; activities can be edited and deleted, automatic entries can't), a stage selector on the deal page, and forms for every kind including logging an activity. Deleting asks first with the server's impact counts. End-to-end tests cover adding, searching, sorting, editing and deleting each kind, the delete consequences, activities and follow-ups, and changes surviving a backend restart. `npm test`: 43 frontend, 161 backend and 20 end-to-end tests pass.
- **Phase 6, pipeline: done.** The board from mockup C: four open columns and a closed column with Won above Lost (last 90 days), column headings with count, value and expected revenue, an "Add deal" button in each, cards with the probability meter and the Late badge, and the totals panel with a slim stage bar. Drag and drop with dnd-kit by mouse and keyboard (with spoken announcements), and each card's "⋯" menu (Move to stage, Move up, Move down). A move shows at once; saves go to the server one at a time, in order, and a rejected move goes back on its own with a message (`frontend/src/lib/pipeline.ts`). Dropping onto a card takes its place, in any column; dropping on a column's empty space puts the card at the bottom. `npm test`: 65 frontend, 161 backend and 28 end-to-end tests pass.
- **Phase 7, dashboard: done.** The dashboard from mockup C: the date and a range picker kept in the URL (`?range=`), four figure tiles, the open pipeline stage bar, Revenue won (line and area, highest and latest months labelled, month to date noted) and Deals won and lost (grouped bars with a legend) on Recharts, the funnel, follow-ups (overdue then coming up, with Done checkboxes) and recent activity. Each chart has a text summary and a table for screen readers, and empty months show as zero. The dataviz palette check flags the brand's Marigold and Coral as hard to tell apart and several fills as low-contrast on white, as spec Decision 1 expected; every colored bar is named, so color is never the only signal. End-to-end tests check every range against figures worked out from the API's deal list. `npm test`: 73 frontend, 161 backend and 31 end-to-end tests pass.
- **Phase 8, accessibility, speed and finish: done.**
  - Keyboard: an end-to-end test does everything with only the keyboard (the sidebar, adding and editing a record, logging an activity, both ways of moving a deal, marking a follow-up done, the dashboard range) and checks that focus is visible after every key press. It found a real bug: typing quickly in a table's search box could lose a key while the URL caught up. The search box now keeps its own text.
  - Contrast: every text color pair was measured against WCAG AA. The Proposal, Negotiation and Lead badges fell just short on their tinted backgrounds, so badge tints are now 12% (from 15%) and Cerulean badges use a slightly darker text shade, `#0E7194` (4.76:1). The `--cerulean-text` token is unchanged, since links pass on white and on the page. Empty values ("–") now use the muted ink.
  - Speed, with 3,000 records of each kind (measured inside the page, with React in development mode as `npm run dev` runs it): table search 56 ms, sort 34 ms, paging 31 ms, pipeline opens in about 230 ms, a move shows in about 80 ms, dashboard opens in about 340 ms. To get there, each pipeline column shows its first 25 cards, with "Show more" at the foot (also loaded on scrolling down). Column counts and totals still cover every deal. Before this change the pipeline took 2.6 to 3.5 seconds to open.
  - The look: `look.spec.ts` saves a screenshot of every screen, checks the three brand fonts are loaded and used, and checks nothing is fetched from outside `127.0.0.1`. The board fits a 1280 px window without scrolling sideways.
  - `npm test`: 73 frontend, 161 backend and 38 end-to-end tests pass.
- **Comparison with mockup C: done.** The running dashboard and pipeline were screenshotted with Playwright at 1440 px and set beside the mockup's two frames. Fixed:
  - The labels under the stage bar (dashboard and pipeline) sat in four equal columns, so most didn't line up with their segment. They now share the width the way the segments do, each under its own segment; only a very small stage's label is kept at least 96 px wide so it stays readable. The bar itself is unchanged and exact.
  - The pipeline's totals panel put the stage bar beside the headline, squeezing the labels to three lines. The headline is now above a full-width bar, as in the mockup.
  - Column headings showed money in full with no currency ("$207,000"); they now read "$207k USD" and "$20.7k expected". Card values are short too ("$38.5k"), as spec 4.7 asks for cards. The mockup has "$24,000 USD" there, and the spec wins.
  - Cards now have the calendar icon before the close date. A late close date is now in Raspberry: the rule was always in the stylesheet, but the date used the global `mono` class instead of the module's, so it never matched. A unit test now covers it.
  - On the dashboard, the Funnel, Follow-ups and Recent activity panels are now the same height, as in the mockup.
  - Not changed, because the spec says otherwise: follow-up dates keep the year ("11 Dec 2026"), the dashboard's stage labels keep "· $134k expected", and the Lost column keeps its "$0 expected" line.
  - The pipeline drag test now scrolls both cards into view before dragging, as a person would. The taller totals panel left its fourth card half hidden below the column, and grabbing it there scrolled the column mid-drag.
  - A full-page Playwright screenshot of the dashboard draws the two charts narrow, because the page is resized while it is captured. The app itself is fine at every window size; take full-length screenshots by making the window as tall as the page instead.
  - `npm test`: 74 frontend, 161 backend and 38 end-to-end tests pass.
- **Faster tests: done.** `npm test` went from about 150 seconds to about 28.
  - End-to-end, from about 117 s to 27 s: the tests run six at a time, each Playwright worker with its own backend and database, so the reset before each test doesn't disturb the others. Vite sends each worker's `/api` requests to its backend by a request header, only when the e2e servers start it (`vite.config.ts`).
  - The servers are started in `e2e/global-setup.ts` straight from `.venv` and `node_modules` and stopped with a plain kill. Playwright's `webServer` stops servers on Windows with `taskkill`, which takes about 9 seconds a call here; the restart test spent 18 of its 22 seconds in two `taskkill` calls and now takes about 3.
  - Backend, from 22 s to about 10: each test copied a fresh database file but made its tables again, about 0.1 s each. The empty database is now made once per run and copied (`tests/conftest.py`).
  - The three suites run at the same time (`scripts/test.mjs`).
  - Under parallel load the pipeline drag test failed 2 times in 18: a mouse press that came while the last drop was still settling didn't start a drag, and the test waited 60 s for a save. Its drag helper now waits until no card is mid-drop, and checks the drag started, so a failure would say so at once. It then passed 36 times out of 36, and the whole end-to-end suite passed three times over (105 tests).
  - The parallel runs also exposed a real bug in the board, about 1 drag in 50 under load: dragging a card into another column could make the board loop ("Maximum update depth exceeded" in the console) and lose the drop. Once the card moved into the new column, the columns changed size and the pointer could seem to be over the old column again, so the card went back and forth. `Board.tsx` now holds the collision on the new column until the next frame, as dnd-kit's own multi-column example does. The three cross-column drag tests then passed 96 times out of 96, and the drag and keyboard tests 112 out of 112.
  - Checked: three full runs in a row passed, and with a failing backend test and a failing end-to-end test planted, `npm test` reported "2 of 3 suites failed" and exited with an error.
- **Fix from review: a new deal in Won or Lost closes today.** The deal form gave every new deal a close date 30 days ahead, including one added from the Won or Lost column, so a deal added as won didn't count in Revenue won until a later month. A new deal's close date now follows its stage: today in Won or Lost (Decision 5), 30 days ahead in an open stage. A date typed by hand is kept. Editing an existing deal is unchanged, since the server already sets the close date when the stage changes. `npm test`: 75 frontend, 161 backend and 38 end-to-end tests pass.

## Where the build differs from the spec

- **Long pipeline columns** show 25 cards at first, with "Show more" (see Phase 8). The spec has every open deal on the board; with thousands of deals that missed NFR-1 by seconds.
- **Dropping a card** onto another card takes that card's place, in its own column or another; dropping on a column's empty space puts it at the bottom of the cards shown. Going by which half of a card the pointer was on made the placeholder flicker.
- **Cerulean badge text** is `#0E7194` rather than `--cerulean-text`, so it reaches 4.5:1 on the badge's tint.
- **Brand colors in charts**: the dataviz palette check finds Marigold and Coral hard to tell apart even with full color vision, and several brand fills under 3:1 on white. Spec Decision 1 kept the brand colors, so every colored bar and segment carries its stage name, the won and lost chart has a legend, and each chart has a text summary and a table for screen readers.

## Still to do

- The check by hand (criterion 10): run `npm run dev` and use Accountable in current Chrome and Edge as a salesperson would, compare each screen with mockup C, keep the browser console open, then run `npm run seed -- --empty`, add a few real records and restart to see them kept.
- pytest prints one warning: Starlette's test client says its `httpx` support is deprecated. It's harmless. The plan names `httpx`, and switching packages was blocked during the build, so it was left as it is.

## Ideas for later

- Dark mode for the UI.

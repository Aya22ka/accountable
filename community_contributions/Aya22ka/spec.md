# Spec: the Accountable MVP

This spec turns `docs/intent.md` into requirements and a design for the MVP. It follows the brand skill (`.claude/skills/brand/SKILL.md`) and the stack in `docs/TECH_STACK.md`. Where this spec and the intent disagree, the intent wins and this spec gets fixed.

## Concerns and decisions

Writing this spec raised nine concerns, and checking it against the problem and the open questions in the intent raised four more. All thirteen are listed below. The chosen look, mockup C, is recorded in [Screens](#46-screens). Each was settled before the build, and the decision is recorded under it.

1. **Six pipeline stages and five brand colors.** The brand gives five colors in order (Sea Green, Marigold, Coral, Cerulean, Raspberry), and there are six stages. Raspberry is also the brand's alert color, which we need for late deals and overdue follow-ups.
   *Decision:* the open stages take the brand order: New Sea Green, Qualified Marigold, Proposal Coral, Negotiation Cerulean. Won is Midnight and Lost is a neutral grey (Sea Mist). Raspberry is kept for "late" and "overdue" only.

2. **Some brand pairings fail basic contrast.** White text on Cerulean measures 3.96:1 and white text on Raspberry 3.62:1, below the 4.5:1 that normal-sized text needs. Sea Green on white measures 1.89:1, so it can't be used for text, focus rings or thin lines on white.
   *Decision:* the brand colors stay as they are for fills, chart marks and large text. Small text and small fills with white text use the darker shades in [Colors](#colors), which all reach at least 4.5:1. Focus rings are Midnight.

3. **Google Fonts and working offline.** The brand fonts come from Google Fonts, but the app must work with no internet connection.
   *Decision:* bundle the three fonts with the app through the `@fontsource` npm packages, so nothing is fetched at runtime.

4. **The Won and Lost columns grow without limit.** Every closed deal stays in Won or Lost. After a year of use those two columns could hold thousands of cards, which would slow the board and make it hard to use.
   *Decision:* the Won and Lost columns show deals closed in the last 90 days, and say so in the column heading. Every deal, however old, is still in the Deals table. The open columns show every open deal.

5. **Close date of a won or lost deal.** The intent says a deal has an "expected or actual" close date, and the monthly dashboard figures depend on it. When a deal is dragged to Won, its close date may still be the expected date, weeks away.
   *Decision:* moving a deal into Won or Lost sets its close date to today. It can be edited afterwards, for example to backdate a deal won last week.

6. **Moving a deal out of Won.** The intent doesn't say what happens if a deal is moved from Won back to an open stage.
   *Decision:* its main contact stays a customer, and the "Became a customer" entry stays in their timeline. The deal's close date is left as it is.

7. **What the funnel and the range picker cover.** "How much value reaches each stage" needs a rule for which deals count. The intent puts the picker on the month-by-month figures only.
   *Decision:* the funnel covers deals created in the selected range. Each bar is the total value of those deals that got at least that far. A Lost deal counts up to the furthest stage it reached before it was lost. The picker also applies to the won figures in the summary row. The open pipeline and expected revenue always describe today.

8. **What "coming up" means for follow-ups.** The intent says follow-ups show on the dashboard as coming up or overdue.
   *Decision:* overdue means a follow-up date before today. Coming up means today and the next 7 days. Later follow-ups show on their record's timeline, and appear on the dashboard as they come within 7 days.

9. **One command for someone non-technical.** `npm run dev` only works once Node.js and uv are installed, and after `npm install` has run once.
   *Decision:* `docs/STATUS.md` lists the two installs as prerequisites, with a link to each. `npm run dev` then does the rest by itself. It installs or updates the dependencies, creates the database with sample data if there isn't one, and opens the browser on the dashboard.

10. **What happened last isn't visible at a glance.** The problem is that nobody can see what happened last with a customer. Without a column for it, you'd have to open each record to find who has gone quiet.
   *Decision:* the Contacts, Organizations and Deals tables each have a sortable "Last activity" column (ORG-2, CON-2, DEAL-2).

11. **What's next gets buried on a record's page.** Timelines are sorted by when an activity happened, so a follow-up due next week on a call logged a month ago sits a month down. Follow-ups more than 7 days away don't show on the dashboard.
   *Decision:* contact, deal and organization pages show an "Open follow-ups" panel above the timeline, soonest first (ACT-7).

12. **Starting with real data.** The business is moving off spreadsheets, and importing is out of scope, so real data goes in by hand. The only reset brings back the sample data, so there's no way to start from an empty database. The intent doesn't ask for this; it was added on purpose.
   *Decision:* `npm run seed -- --empty` deletes all data and loads nothing (DATA-6).

13. **Nothing stops other computers reaching it.** The MVP has no sign-in, so anyone who could reach it over the network could read and change every record. Making it available beyond this computer is an open question for later.
   *Decision:* the backend and the frontend listen only on `127.0.0.1`, so only this computer can open the app (NFR-7).

### Smaller assumptions

These were accepted along with the decisions above.

- A contact has one Name field, not first and last name.
- Deal values are whole US dollars.
- The main contact of a deal doesn't have to work at the deal's organization. Picking a contact whose organization is set, on a deal that has none, fills in the organization; it can be changed.
- When a deal's main contact changes, its earlier activities stay linked to the contact they were logged with.
- An activity logged on a contact can be linked to a deal where that contact is the main contact.
- Moving a card within its own column changes only its place. It doesn't count as a change of stage, so no timeline entry is added.
- The sample data's dates are set relative to the day it's created, so running `npm run seed` again brings the dates up to date.
- Times are shown in the computer's local time zone, and dates are calendar dates with no time zone.

## 1. Scope

The MVP is the sales CRM described in `docs/intent.md`: a Dashboard, Organizations, Contacts, Deals and a Pipeline. Its four kinds of record are organizations, contacts, deals and activities. It's for one person on their own computer, runs offline, keeps every change, and comes with sample data.

These are out of scope, as the intent says: sign-in, user accounts or several users; dark mode or a layout for phones; AI features; email, calendar or phone integrations; currencies other than US dollars; reports beyond the dashboard; tags or custom fields; changing the pipeline stages; importing or exporting data.

## 2. Requirements

Each requirement has an ID so the plan and the tests can refer to it.

### 2.1 Navigation

- **NAV-1** A sidebar on every page links to the five sections in this order: Dashboard, Pipeline, Deals, Contacts, Organizations. The current section is marked.
- **NAV-2** The app opens on the Dashboard.
- **NAV-3** Every record page has a link back to its section's table, and every linked record on it (organization, contact, deal) is a link to that record's page.
- **NAV-4** Every page has its own URL, so refresh, back and forward work as expected.

### 2.2 Tables

These apply to the Organizations, Contacts and Deals tables.

- **TAB-1** A search box filters the rows as you type. It matches any text column, case-insensitively.
- **TAB-2** Clicking a column heading sorts by it. Clicking again reverses the order. The sorted column shows its direction.
- **TAB-3** An "Add" button opens a form for a new record.
- **TAB-4** Each row has Edit and Delete actions. Clicking elsewhere on the row opens the record's page.
- **TAB-5** Tables show 50 rows a page, with page controls and a count, such as "1–50 of 2,140".
- **TAB-6** Search, sort and page are kept in the URL, so they survive a refresh and the back button.
- **TAB-7** An empty result says so, such as "No contacts match "smith"".

### 2.3 Deleting

- **DEL-1** Delete always asks first. The question names the record and says exactly what happens to linked records, with counts. For example: "Delete Acme Corp? Its 4 contacts and 3 deals will be kept and will no longer belong to an organization."
- **DEL-2** Deleting an organization keeps its contacts and deals, which no longer have an organization.
- **DEL-3** Deleting a contact keeps their deals, which no longer have a main contact. The contact's activities are deleted, except those also linked to a deal, which stay on the deal. Their "Became a customer" entries are deleted.
- **DEL-4** Deleting a deal deletes its stage-change entries and its activities, except activities also linked to a contact, which stay on the contact. "Became a customer" entries that name the deal stay on the contact's timeline.
- **DEL-5** A delete happens in one database transaction: all of it, or none of it.

### 2.4 Organizations

- **ORG-1** Fields: Name (required), Website, Industry, Notes.
- **ORG-2** Table columns: Name, Industry, Website, Contacts (count), Open deals (count), Open pipeline (value), Last activity.
- **ORG-3** The organization page shows its details, its contacts, its deals, the open follow-ups of its contacts and deals (ACT-7), and one timeline. The timeline holds every activity, stage change and "Became a customer" entry linked to any of its contacts or deals, newest first, with each entry saying which contact or deal it belongs to.

### 2.5 Contacts

- **CON-1** Fields: Name (required), Email, Phone, Job title, Organization, Status (Lead, Qualified or Customer; new contacts default to Lead).
- **CON-2** Table columns: Name, Organization, Job title, Email, Phone, Status, Last activity. A status filter above the table offers All, Leads, Qualified and Customers. The filter is kept in the URL.
- **CON-3** The contact page shows their details, their organization, the deals where they're the main contact, their open follow-ups (ACT-7), and their timeline. The timeline holds their activities, including those logged on their deals, and their "Became a customer" entries, newest first.
- **CON-4** "Log activity" on the contact page.

### 2.6 Deals

- **DEAL-1** Fields: Name (required), Organization, Main contact, Stage (default New), Value in USD (required, whole dollars, zero or more), Probability of close (0–100%), Close date (required).
- **DEAL-2** Table columns: Name, Organization, Main contact, Stage, Value, Probability, Expected revenue (value × probability), Close date, Last activity.
- **DEAL-3** A deal is late when its stage is open (New, Qualified, Proposal or Negotiation) and its close date is before today. A late deal shows a "Late" badge next to its close date in the table and on its pipeline card.
- **DEAL-4** The deal page shows its details, its organization and main contact, its open follow-ups (ACT-7), and its timeline. The timeline holds its activities and its stage changes, newest first.
- **DEAL-5** "Log activity" on the deal page.
- **DEAL-6** The stage can be changed from the deal form, from the deal page, or on the pipeline. All three follow the same rules (see [Business rules](#43-business-rules)).

### 2.7 Pipeline

- **PIPE-1** One column per stage, in order: New, Qualified, Proposal, Negotiation, Won, Lost; Won and Lost share the last column, one above the other (see [Screens](#46-screens)). Each card in an open column shows the deal's name, organization, value, probability (as a figure and a meter), close date and a "Late" badge when late. Cards in Won and Lost show the name, value and probability.
- **PIPE-2** Dragging a card to another column changes the deal's stage. Dragging it within or across columns places it exactly where it's dropped, and it stays there after a refresh.
- **PIPE-3** Every move can also be done with the keyboard. Each card has a "Move" menu (Move to stage…, Move up, Move down), and the drag-and-drop library's keyboard mode works as well (see [Accessibility](#48-accessibility)).
- **PIPE-4** Each column has an "Add deal" button that opens the deal form with that stage already chosen. The new deal goes to the top of the column.
- **PIPE-5** Above the board are the total value and the expected revenue of all open deals. Each column heading shows its deal count, total value and expected revenue. All of them update as soon as a card moves, before the server replies.
- **PIPE-6** If saving a move fails, the card goes back to where it was and a message says the move wasn't saved.
- **PIPE-7** The Won and Lost columns show deals closed in the last 90 days (Decision 4).
- **PIPE-8** Clicking a card opens the deal's page.

### 2.8 Activities and follow-ups

- **ACT-1** Fields: Type (Note, Call or Email), Description (required), When (date and time, default now), Follow-up date (optional), Done (shown only when there's a follow-up date).
- **ACT-2** An activity logged on a deal is linked to the deal and to the deal's main contact, if it has one.
- **ACT-3** An activity logged on a contact can optionally be linked to one of their deals, chosen from a list.
- **ACT-4** Activities can be edited and deleted from any timeline they appear in. Deleting one asks first.
- **ACT-5** A follow-up that isn't done shows on the dashboard. It's "Overdue" if its date is before today, and "Coming up" if its date is today or within the next 7 days (Decision 8). Ticking it done removes it from the dashboard. It stays in the timeline, marked done.
- **ACT-6** Timelines put each entry's type on an icon, and show its date, its text and, on organization timelines, the contact or deal it belongs to. A timeline shows 25 entries, then "Show more".
- **ACT-7** Contact, deal and organization pages have an "Open follow-ups" panel above the timeline. It lists every follow-up on that record that isn't done, however far ahead, soonest first, with overdue ones marked "Overdue". Each has a Done checkbox. When there are none, the panel says "No open follow-ups".
- **ACT-8** "Last activity" in a table is the date of the most recent timeline entry for that record (an activity or an automatic entry). For an organization it covers its contacts and deals too. A record with none shows a dash and sorts last.

### 2.9 Automatic entries

- **AUTO-1** When a deal's stage changes, its timeline gets an entry such as "Moved from Proposal to Negotiation". The same entry shows in the dashboard's recent activity.
- **AUTO-2** When a deal moves to Won and its main contact isn't a customer, the contact becomes a customer. Their timeline gets an entry such as "Became a customer (won Acme renewal)".
- **AUTO-3** Automatic entries can't be edited or deleted by hand.

### 2.10 Dashboard

- **DASH-1** A range picker offers Last 3 months, Last 6 months, Last 12 months (the default) and Year to date. The choice is kept in the URL.
- **DASH-2** A summary row of four figures. Revenue won and Deals won cover the selected range. Open pipeline and Expected revenue are for today.
- **DASH-3** A line chart of revenue won per month across the range.
- **DASH-4** A bar chart of deals won and deals lost per month across the range.
- **DASH-5** A funnel of the value that reached each stage, for deals created in the range (Decision 7).
- **DASH-6** The open pipeline by stage: a full-width bar split by stage, with the value, number of deals and expected revenue of each open stage.
- **DASH-7** Follow-ups: overdue first, then coming up, each with a Done checkbox and a link to its contact or deal.
- **DASH-8** Recent activity: the latest 10 activities and automatic entries, each linking to its record.
- **DASH-9** Months with no data show as zero, not as gaps. Each chart has a text summary for screen readers.

### 2.11 Data and commands

- **DATA-1** Every change is saved to the SQLite database as soon as it's made, and is still there after a refresh or a restart.
- **DATA-2** On first start, with no database, the app creates one and fills it with the sample data.
- **DATA-3** `npm run seed` deletes all data and loads fresh sample data. If the app is running, a refresh shows the new data.
- **DATA-4** `npm run dev` starts the backend and the frontend together and opens the dashboard in the browser (Decision 9).
- **DATA-5** `npm test` runs the frontend unit tests, the backend unit tests and the end-to-end tests, against a database of their own, and fails if any test fails.
- **DATA-6** `npm run seed -- --empty` deletes all data and loads nothing, to start using Accountable with real records (Decision 12). It asks for confirmation in the terminal first, because the data can't be brought back; `--yes` skips the question, for the tests. On its next start, the app doesn't refill an empty database with sample data, because the database already exists. Only a missing database file gets sample data.

## 3. Non-functional requirements

- **NFR-1 Speed.** With 3,000 records of each kind: search, sort and paging update in under 100 ms; the pipeline opens in under 1 second and a drag feels instant; the dashboard loads in under 1 second.
- **NFR-2 Browsers.** Works in the current Chrome and Edge. Firefox and Safari are not tested.
- **NFR-3 Screens.** Designed for laptop and desktop screens, 1280 px wide and up, where the whole pipeline board fits without scrolling sideways. At 1024 px everything still works, with the pipeline scrolling sideways.
- **NFR-4 Offline.** Nothing is loaded from the internet at runtime: fonts, icons and libraries are bundled.
- **NFR-5 Accessibility.** Everything can be done with the keyboard, focus is always visible, every form field has a label, and text meets WCAG AA contrast (4.5:1, or 3:1 for large text).
- **NFR-6 Errors.** If the server is unreachable or rejects a change, the screen says so in plain words and nothing is lost silently. The browser console shows no errors in normal use.
- **NFR-7 Local only.** The backend and the frontend listen only on `127.0.0.1`, never on `0.0.0.0` or other network addresses, so other computers can't reach the app (Decision 13). The backend sends no CORS headers, because the browser only talks to it through the Vite proxy.

## 4. Design

### 4.1 Architecture

```
Browser ── React app (Vite, port 5173) ── /api/* proxied ──> FastAPI (port 8000) ── SQLAlchemy Core ──> SQLite file
```

- **Backend** in `backend/`: FastAPI, Pydantic models for requests and replies, SQLAlchemy Core for every query (no raw SQL). The business rules live in a service layer, not in the routes, so they can be unit-tested directly.
- **Database**: one SQLite file at `data/accountable.db`, which git ignores. The `ACCOUNTABLE_DB` environment variable overrides the path, and the tests use it to get their own database. Foreign keys are switched on, and WAL mode lets `npm run seed` run while the app is open.
- **Frontend** in `frontend/`: React, TypeScript and Vite. The Vite dev server proxies `/api` to the backend, so the browser sees one origin. Both servers bind to `127.0.0.1` only (NFR-7).
- **Root `package.json`**: npm workspaces with `frontend/`; scripts `dev`, `test` and `seed`, using `concurrently` to run both servers.

Suggested layout:

```
backend/app/
  main.py            app, routers, startup (create tables, seed if empty)
  db.py              engine, metadata, table definitions
  schemas.py         Pydantic models
  services/          organizations, contacts, deals, activities, timeline, dashboard
  routers/           one per resource
  seed.py            sample data, also run by `npm run seed`
backend/tests/
frontend/src/
  api/               typed client and TanStack Query hooks
  components/        shared UI: tables, forms, dialogs, timeline, badges, money
  pages/             one folder per section
  theme/             brand tokens and global styles
e2e/                 Playwright tests
data/                the SQLite file (git-ignored)
```

### 4.2 Data model

All tables have `id` (integer primary key), `created_at` and `updated_at` (UTC timestamps).

**organizations**

| Column | Type | Notes |
|---|---|---|
| name | text, required | |
| website | text | |
| industry | text | Free text, with suggestions from values already used |
| notes | text | |

**contacts**

| Column | Type | Notes |
|---|---|---|
| name | text, required | |
| email, phone, job_title | text | |
| organization_id | FK → organizations, nullable | `ON DELETE SET NULL` |
| status | `lead` \| `qualified` \| `customer` | Default `lead` |

**deals**

| Column | Type | Notes |
|---|---|---|
| name | text, required | |
| organization_id | FK → organizations, nullable | `ON DELETE SET NULL` |
| contact_id | FK → contacts, nullable | The main contact, `ON DELETE SET NULL` |
| stage | `new` \| `qualified` \| `proposal` \| `negotiation` \| `won` \| `lost` | |
| value | integer, ≥ 0 | Whole US dollars |
| probability | integer, 0–100 | |
| close_date | date, required | Expected, or actual once Won or Lost |
| position | real | Order within its stage column, smaller is higher |
| furthest_stage | stage | Furthest open-or-won stage reached, for the funnel |

**activities**

| Column | Type | Notes |
|---|---|---|
| type | `note` \| `call` \| `email` | |
| contact_id | FK → contacts, nullable | |
| deal_id | FK → deals, nullable | A check makes sure at least one of the two is set |
| description | text, required | |
| occurred_at | timestamp | "When" |
| follow_up_date | date, nullable | |
| done | boolean, default false | |

**events** (automatic timeline entries)

| Column | Type | Notes |
|---|---|---|
| kind | `stage_change` \| `became_customer` | |
| deal_id | FK → deals, nullable | |
| contact_id | FK → contacts, nullable | Set for `became_customer` |
| from_stage, to_stage | stage, nullable | Set for `stage_change` |
| deal_name | text | The deal's name when it happened, so "Became a customer (won …)" still reads right after the deal is renamed or deleted |
| occurred_at | timestamp | |

Indexes on every foreign key, on `deals(stage, position)`, on `deals(close_date)`, on `activities(follow_up_date, done)` and on `occurred_at` in both timeline tables.

The deletes in DEL-2 to DEL-4 depend on whether an activity also has the other link, so the service layer does them in a single transaction rather than relying only on `ON DELETE` rules.

### 4.3 Business rules

**Stages and probability**

| Stage | Usual probability | Open? |
|---|---|---|
| New | 10% | Yes |
| Qualified | 25% | Yes |
| Proposal | 50% | Yes |
| Negotiation | 75% | Yes |
| Won | 100% | No |
| Lost | 0% | No |

- A new deal takes its stage's usual probability unless one is entered.
- When a deal's stage changes, from any screen, the service in one transaction:
  1. sets the probability to the new stage's usual value, unless the same save also sets the probability by hand;
  2. records a `stage_change` event;
  3. updates `furthest_stage` if the new stage is further along (Lost never counts);
  4. if the new stage is Won or Lost, sets the close date to today (Decision 5);
  5. if the new stage is Won and the main contact isn't a customer, makes them a customer and records a `became_customer` event.
- A probability set by hand stays until the next change of stage.
- Expected revenue of a deal = value × probability ÷ 100, rounded to the dollar.

**Pipeline order.** Each deal has a `position`. A drop sends the deal's new stage and its neighbours (the deals just above and below where it landed). The server sets the position halfway between them, or one step past the end. If two positions get too close, the server renumbers that column. New deals go to the top of their column.

**Timelines** merge activities and events and sort them newest first by `occurred_at`:

- Deal: activities with that `deal_id`, and its `stage_change` events.
- Contact: activities with that `contact_id`, and their `became_customer` events.
- Organization: the activities and events of its current contacts and deals, without duplicates (an activity linked to both a contact and a deal of the organization appears once).

**Dashboard figures** for a range of months *M* (3, 6 or 12 full months ending with the current month, or January to now for Year to date):

- Revenue won and Deals won: deals in Won whose close date falls within *M*, summed or counted by month.
- Deals lost per month: deals in Lost whose close date falls within *M*.
- Open pipeline: total value of open deals. Expected revenue: total expected revenue of open deals.
- Funnel: deals created within *M*. For each stage New to Won, the total value of deals whose `furthest_stage` is at or beyond it.
- The server computes all figures in one request, so the charts and the numbers always agree.

### 4.4 API

JSON over HTTP under `/api`. Lists return every matching row; at a few thousand rows that's quick, and it lets the tables search and sort instantly in the browser.

| Method and path | Purpose |
|---|---|
| `GET /api/organizations` | All organizations, with contact count, open deal count, open pipeline value and last activity date |
| `POST /api/organizations` | Create |
| `GET /api/organizations/{id}` | One organization with its contacts, its deals and the open follow-ups across them |
| `PATCH /api/organizations/{id}` | Update |
| `DELETE /api/organizations/{id}` | Delete (DEL-2) |
| `GET /api/organizations/{id}/timeline` | Its combined timeline, paged |
| `GET /api/contacts?status=` | All contacts, optionally one status, with last activity date |
| `POST`, `GET`, `PATCH`, `DELETE /api/contacts/{id}` | As above (DEL-3) |
| `GET /api/contacts/{id}/timeline` | |
| `GET /api/deals` | All deals, with organization and contact names, expected revenue, a `late` flag and last activity date |
| `POST`, `GET`, `PATCH`, `DELETE /api/deals/{id}` | As above (DEL-4). A `PATCH` that changes `stage` follows the stage rules |
| `POST /api/deals/{id}/move` | `{stage, before_id, after_id}` from the pipeline |
| `GET /api/deals/{id}/timeline` | |
| `GET /api/pipeline` | Deals for the board (open, plus Won and Lost from the last 90 days), in order |
| `POST /api/activities` | Create (ACT-2 fills in the contact from the deal) |
| `PATCH`, `DELETE /api/activities/{id}` | Edit, delete |
| `GET /api/{organizations\|contacts\|deals}/{id}/delete-impact` | Counts for the delete question (DEL-1) |
| `GET /api/dashboard?range=3m\|6m\|12m\|ytd` | Every dashboard figure, follow-ups and recent activity |

Errors return a status code and `{"detail": "…"}` in plain words, such as "That deal no longer exists". Bad input returns 422 with the field at fault, so the form can show it next to the field.

### 4.5 Frontend libraries

Popular, well-supported libraries, as `docs/TECH_STACK.md` asks:

| Need | Library |
|---|---|
| Routing | React Router |
| Server data, caching and instant updates | TanStack Query |
| Tables (sort, filter, paging) | TanStack Table |
| Pipeline drag and drop, with keyboard support | dnd-kit (`@dnd-kit/core`, `@dnd-kit/sortable`) |
| Charts | Recharts |
| Accessible dialogs, menus, selects, checkboxes | Radix UI primitives |
| Forms and validation | React Hook Form with Zod |
| Icons | Lucide |
| Dates | date-fns |
| Fonts | `@fontsource/instrument-sans`, `@fontsource/instrument-serif`, `@fontsource/jetbrains-mono` |

Styling is CSS Modules with the brand tokens as CSS custom properties in `theme/`.

Routes: `/` (Dashboard), `/pipeline`, `/deals`, `/deals/:id`, `/contacts`, `/contacts/:id`, `/organizations`, `/organizations/:id`.

### 4.6 Screens

#### Chosen look: mockup C, Bold tiles

Three mockups of the dashboard and pipeline were made in `docs/mockups/`, each an HTML file with a screenshot beside it. Mockup C, Bold tiles (`docs/mockups/mockup-c-bold-tiles.html` and `.png`), was chosen. It's the reference for the look of every screen, and the layout below follows it. Where the mockup and this spec differ, this spec wins.

What sets C apart from A (Clear ledger) and B (Midnight frame):

- The four headline figures are tiles filled with the brand colors, so the dashboard's state reads at a glance.
- A full-width bar shows the open pipeline by stage on both the dashboard and the pipeline, which ties the two screens together.
- The whole pipeline board fits on a laptop screen with no sideways scrolling: the four open stages share the width, and Won and Lost share one narrower column.
- Each pipeline card has a meter for its probability of close.

**Layout.** The sidebar is a white rounded panel, 216 px wide, floating 16 px in from the edges of the page background. At the top are the wordmark (a Midnight rounded square with a Sea Green "A", then "Accountable") and the tagline in Instrument Serif. Below are the five sections, each with an icon and a label; the current one is a Midnight rounded bar with white text. The main area has a page header: a short line in Instrument Serif above the title, which is in Instrument Sans at 28 px, with the page's main action or the range picker on the right. The header has no rule under it. Content sits in white rounded panels separated by 16–20 px of space.

**Dashboard.** Top to bottom:

1. Header: the date in Instrument Serif, such as "Wednesday 9 December 2026", above "Dashboard". On the right, the range picker, a segmented control on white: 3 months · 6 months · 12 months · Year to date. The chosen range is a Sea Green segment with Midnight text.
2. Four figure tiles in a row, filled with color: Revenue won (Sea Green), Deals won (Marigold), Open pipeline (Coral), each with Midnight text, and Expected revenue (Midnight, with white text and a Sea Mist comparison line). Each has a label, a large JetBrains Mono figure, and a comparison line such as "26 open deals · 4 late".
3. "Open pipeline", a full-width panel. It shows a 40 px bar split into the four open stages in their colors, each segment as wide as its share of the open value, with 2 px gaps between segments. Under each segment are the stage name, its value, its number of deals and its expected revenue, such as "$318k · 6 deals · $159k expected". There's a "View pipeline" link at the top right. This is the open pipeline by stage in DASH-6.
4. Two charts side by side, of equal width. Left: "Revenue won", a 2 px Sea Green line with a light Sea Green area fill under it, the one gradient on the page. The highest month and the latest month are labelled, and a note says the current month is month to date. Right: "Deals won and lost", a grouped bar chart with won in Sea Green and lost in the chart grey `#8FA3A9`, with a legend.
5. Three panels side by side. "Funnel" has horizontal bars, one per stage from New to Won in the stage colors. Each bar has the stage name and its share of New as the row label, and its value at the bar's end. "Follow-ups" lists Overdue (Raspberry badge with a count) then Coming up. Each row has a Done checkbox, the type icon, the description, the due date and a link to the contact or deal. "Recent activity" shows the latest 10 entries.

Charts use Midnight and muted ink for axis text, a light grid (`#E1E8EA`), tooltips on white panels, and money on axes in short form ("$40k") with the axis titled "USD". Every colored bar or segment carries its stage name, because Marigold and Coral are hard to tell apart by color alone.

**Pipeline.**

- **Header:** "26 open deals · 4 late" in Instrument Serif above "Pipeline", and an "Add deal" button on the right.
- **Totals panel:** a white panel with "Open pipeline $1,010,000 USD · expected $436,100 USD" and a slim 12 px version of the dashboard's stage bar, labelled the same way.
- **Board:** five columns fill the rest of the screen. The four open stages (New, Qualified, Proposal, Negotiation) share the width equally, at no less than 170 px each, which fits the board at 1280 px (216 px sidebar and its 16 px margin, 60 px of page padding, the 236 px closed column and four 14 px gaps). A fifth column, 236 px wide, holds Won above Lost, each taking half the height. Below 1280 px wide, the board scrolls sideways. Each column, and each half of the closed column, scrolls on its own. Columns sit on a light translucent white over the page background.
- **Column heading:** a 10 px dot in the stage color, the stage name, the count and a "+" button to add a deal in that stage. Below them, the total value on one line and the expected revenue on the next. Won and Lost add "Closed in the last 90 days".
- **Card in an open column:** a white rounded card with:
  - the deal name in semibold, with the "⋯" menu for the move actions;
  - the organization;
  - a 4 px meter in the stage color, filled to the probability of close;
  - the value in JetBrains Mono, with the probability on the right;
  - the close date, with a Raspberry "Late" badge when late.
- **Card in Won or Lost:** a compact card with the deal name, the "⋯" menu, the value and the probability. The organization, meter and close date are left out to save height; the deal page has them.
- **While dragging:** the card lifts with a soft shadow, and a placeholder of the same height shows where it will land. The column under the pointer gets a faint tint of its stage color.

**Tables (Organizations, Contacts, Deals).** One white panel holds the toolbar (search box, and on Contacts the status filter) and then the table. Rows are 48 px high, with a light hover background and no vertical lines; rows are separated by a 1 px `#E8EEF0` line. Numbers and dates are right-aligned in JetBrains Mono. Stage and status show as small badges. Row actions (Edit, Delete) are icon buttons with text labels for screen readers, always visible. Page controls sit at the bottom right.

**Record pages.** Two columns. The left (about a third) is a white panel of details, with Edit and Delete buttons at the top. For a deal, the stage is shown with a stage selector and the expected revenue. The panel lists linked records as links. The right column holds, from the top: for organizations, small panels for contacts and deals; the "Open follow-ups" panel (ACT-7), with overdue rows marked by a Raspberry "Overdue" badge; and the timeline panel, with "Log activity" at the top.

**Forms.** Forms open in a dialog with a title such as "New deal" or "Edit Acme renewal". Each label sits above its field. Required fields say "Required". Errors show under the field in the Raspberry text shade, with an icon, not by color alone. "Save" is a primary button, with "Cancel" beside it. Escape closes, and focus returns to the button that opened the dialog. The organization and contact fields are searchable selects.

**Delete question.** An alert dialog titled "Delete Acme Corp?" with the consequences from DEL-1 as a sentence or a short list. The buttons are "Delete" (Raspberry text shade, with white text) and "Cancel". Focus starts on Cancel.

**Messages.** A small toast at the bottom right confirms saves and deletes, such as "Deal saved". Errors stay until dismissed.

**Empty states.** A sentence and the main action, such as "No deals yet." with an "Add deal" button.

### 4.7 Visual design

The brand skill takes priority over any general design guidance.

#### Fonts

- Instrument Sans for headings, body, labels and buttons. Headings are 600 weight, body 400, at 14 px for tables and forms and 15 px for body text.
- JetBrains Mono for money, counts, percentages, dates in tables, and IDs.
- Instrument Serif for accents only: the tagline under the wordmark in the sidebar ("Sales, kept in order"), the short line above each page title (the date on the dashboard, "26 open deals · 4 late" on the pipeline), and the empty-state lines.

#### Colors

Brand colors, as tokens:

| Token | Value | Use |
|---|---|---|
| `--sea-green` | `#06D6A0` | Primary fills (primary button, New stage, won series), Midnight text on it |
| `--marigold` | `#FFC145` | Qualified stage, secondary highlights, Midnight text |
| `--coral` | `#F78C6B` | Proposal stage, Midnight text |
| `--cerulean` | `#118AB2` | Negotiation stage, information |
| `--raspberry` | `#EF476F` | Late and overdue, destructive actions |
| `--midnight` | `#073B4C` | All body text, Won stage, focus ring |
| `--sea-mist` | `#CDD8DB` | Lost stage dot and badge, disabled, comparison line on the Midnight tile |
| `--chart-grey` | `#8FA3A9` | Lost bars in charts, where Sea Mist is too faint on white |
| `--page` | `#F0F4F5` | Page background |
| `--panel` | `#FFFFFF` | Panels and cards |

Text shades, for small text and for small fills with white text, each at least 4.5:1 on both white and the page background (Decision 2):

| Token | Value | Use |
|---|---|---|
| `--sea-green-text` | `#047E5E` | Sea Green text, links in success messages |
| `--marigold-text` | `#8C6A26` | Marigold text |
| `--coral-text` | `#A35C47` | Coral text |
| `--cerulean-text` | `#0F789B` | Links, information text, small Cerulean badges with white text |
| `--raspberry-text` | `#C63B5C` | Error text, "Late" and "Overdue" badges, the Delete button with white text |

Midnight on white measures 12.1:1, and on the page background 10.9:1. Secondary text, such as labels and dates under a name, is `--ink-muted` `#456C79`, which measures 5.7:1 on white and 5.2:1 on the page background.

Badges: stage badges have a 15% tint of the stage color with the stage's text shade (Midnight for Won, Midnight on Sea Mist for Lost). Status badges: Lead in Cerulean, Qualified in Marigold, Customer in Sea Green, each with the same tint-and-shade treatment.

#### Surfaces and shapes

- Page background `#F0F4F5`; panels and cards white, rounded 12 px (cards 10 px, buttons and inputs 8 px), with no outline. A very soft shadow (`0 1px 2px rgba(7,59,76,0.06)`) separates panels from the page.
- No border on one edge of a panel, and no single line across the top of the page. Late deals are marked with a badge, never with a colored edge.
- Gradients: only the soft fill under the revenue line.
- Inputs: white with a 1 px `#7C9299` outline, which measures 3.3:1 on white, the minimum for a field's edge. The brand's "no outline" rule is for panels, and a field needs a visible edge to be found. Focus ring is Midnight.

#### Copy and formatting

- Plain business English, short labels, sentence case, no exclamation marks, no jargon. Buttons say what they do: "Add deal", "Log activity", "Save", "Delete".
- Money always shows its currency: "$48,000 USD" in full. In tight places, such as cards, chart axes and column headings, it's "$48k", with "USD" in the column heading or axis title.
- Probabilities as "75%". Dates as "9 Dec 2026", and as "Today", "Tomorrow" or "3 days overdue" for follow-ups. Times as "14:30".

### 4.8 Accessibility

- Every control can be reached with Tab in a sensible order, and works with Enter or Space. A "Skip to content" link comes first.
- Focus ring: 2 px solid Midnight with 2 px offset, on every focusable element, never removed.
- Every field has a visible label tied to it. Errors are linked to their field with `aria-describedby`.
- Dialogs trap focus and return it on close (Radix does this).
- Pipeline by keyboard, in two ways:
  1. The card's "⋯" menu: "Move to stage" (a list of the other stages), "Move up" and "Move down".
  2. dnd-kit's keyboard mode: focus a card, press Space to pick it up, use the arrow keys to move it between and within columns, Space to drop, Escape to cancel. Each step is announced to screen readers, such as "Acme renewal moved to Negotiation, position 2 of 5".
- Charts have a text summary and are not the only place the key figures appear; the summary cards repeat them.
- Color is never the only signal: Late and Overdue have words, stages have names, and chart series have legends.
- Sortable column headings are buttons with `aria-sort`.

### 4.9 Performance

- The tables load all rows once, then search, sort and page in the browser with TanStack Table, showing 50 rows at a time.
- The pipeline renders open deals plus 90 days of Won and Lost. A card move updates the TanStack Query cache at once and saves in the background (PIPE-5, PIPE-6).
- The dashboard is one request. The backend computes the figures with grouped queries using the indexes in 4.2.
- Timelines load 25 entries at a time.
- A test fills a database with 3,000 records of each kind and checks the times in NFR-1.

### 4.10 Sample data

`backend/app/seed.py` creates, relative to the day it runs:

- 15 organizations across several industries, such as software, manufacturing, retail, healthcare, logistics and professional services, with websites and short notes.
- About 45 contacts, mostly linked to organizations, a few without one, at every status: about 20 leads, 10 qualified and 15 customers.
- About 60 deals at every stage, with values from $2,000 to $250,000 USD:
  - Won and lost deals spread over the past 12 months, so every month of the charts has data;
  - open deals expected to close in the coming three months;
  - 4 or 5 open deals running late.
- Stage-change events and `furthest_stage` values consistent with each deal's history, so the funnel and timelines look real, and "Became a customer" events for customers with won deals.
- About 150 activities spread over the past months, linked to contacts, deals or both. About 8 follow-ups are coming up, 5 are overdue and some are done.

The same random seed is used every time, so the sample data is the same apart from the dates.

### 4.11 Running and testing

- `npm run dev`: installs dependencies if needed (`npm install`, and `uv sync` through `uv run`), starts FastAPI on `127.0.0.1:8000` and Vite on `127.0.0.1:5173` together, and opens the dashboard.
- `npm run seed`: resets the database to the sample data.
- `npm run seed -- --empty`: after a confirmation, empties the database to start with real data.
- `npm test`: Vitest, then pytest, then Playwright. Playwright uses the installed Chrome (`channel: "chrome"`), starts both servers itself against a temporary database, and stops them at the end.
- `docs/STATUS.md` says how to install the prerequisites and run the app.

What the tests cover, in outline (the plan's Proof section has the detail):

- **Backend unit tests:** each business rule in 4.3 (probability on stage change, hand-set probability kept, Won → customer, close date on Won or Lost, `furthest_stage`), each delete rule, timeline contents and order, dashboard figures for every range including Year to date across a year boundary, the pipeline ordering, last activity dates, open follow-ups per record, and the empty reset.
- **Frontend unit tests:** money and date formatting, the late rule, table search and sort, the forms' validation, and the pipeline totals after a move.
- **End-to-end tests:** each success criterion in the intent, including a refresh after every change, a drag on the pipeline with the mouse and a move with only the keyboard, the delete questions, the range picker, and no errors in the console.

## 5. Success criteria and where they're met

| Intent criterion | Spec |
|---|---|
| 1. One command, lands on the dashboard with sample data | DATA-2, DATA-4, 4.10, 4.11, Decision 9 |
| 2. Add, search, sort, edit, delete; kept after refresh and restart; delete rules; reset | TAB-1 to TAB-7, DEL-1 to DEL-5, DATA-1, DATA-3, DATA-6 |
| 3. Contacts filter, linked records, organization timeline | CON-2, CON-3, ORG-3, NAV-3 |
| 4. Pipeline drag, probability, place kept, totals, add in column, late | PIPE-1 to PIPE-8, DEAL-3, 4.3 |
| 5. Activities and stage changes in timelines; deal activity on contact; follow-ups | ACT-1 to ACT-8, AUTO-1, 4.3 |
| 6. Dashboard figures per range; won makes a customer | DASH-1 to DASH-9, AUTO-2, 4.3 |
| 7. Sharp, on brand, stunning dashboard with line, bar and pipeline visual | 4.6, 4.7 |
| 8. Keyboard only, visible focus | NFR-5, PIPE-3, 4.8 |
| 9. Responsive with thousands of records; Chrome and Edge | NFR-1, NFR-2, 4.9 |
| 10. Used end to end in a real browser, no console errors | NFR-6, 4.11 |

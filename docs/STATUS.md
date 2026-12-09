The project has not yet started.

- Moved the brand guide from `docs/BRAND.md` into the `brand` project skill at `.claude/skills/brand/SKILL.md`, which loads for any UI work.
- Firmed up `docs/intent.md` after an interview: rules for what happens to linked records on delete, the stage probabilities, activities linked to both a contact and a deal, winning a deal makes the contact a customer, a range picker on the dashboard, a timeline on organization pages, browser support (Chrome and Edge), scale (a few thousand records) and basic keyboard accessibility.
- Wrote `docs/spec.md`: requirements and design for the MVP, following the brand skill, with nine concerns at the top. All nine proposals were accepted and are recorded as decisions.
- Checked the spec against the intent's problem and open questions, and added four decisions: a "Last activity" column in every table, an "Open follow-ups" panel on record pages, `npm run seed -- --empty` to start with real data, and both servers listening on `127.0.0.1` only.
- Made three mockups of the dashboard and pipeline in `docs/mockups/` (A: Clear ledger, B: Midnight frame, C: Bold tiles), each an HTML file with a Playwright screenshot beside it. Mockup C, Bold tiles, was chosen and is recorded in `docs/spec.md` section 4.6.
- Wrote `docs/plan.md`: the files that change, the order of work in nine phases (0 to 8), the risks and the tests that prove it. No code yet.

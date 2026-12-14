# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It describes the whole product as it stands today, and it's the authority on what the code should do.

- `docs/spec.md`: the whole product, its requirements and its design
- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: how code is written here. Follow it in every change.
- `docs/STATUS.md`: what's done so far
- `docs/REVIEW.md`: how every change is reviewed
- `docs/changes/<branch name>/`: one folder per change, named after the change's git branch, with its `intent.md` (what the change is for) and its `plan.md` (how it gets built)

## Changes

- The current change is the one named by the current git branch. Read only its folder in `docs/changes/`. If the branch has no folder, as on `main`, read none.
- The other folders in `docs/changes/` are a record of past changes. Don't read them, and don't take them as a description of the product: `docs/spec.md` is that.
- When a change alters the product, update `docs/spec.md` in the same change, so it describes the product as it will be once the change is merged.
- At Deploy, after the review fixes and before the merge, follow `docs/IMPROVE.md`.

Update `docs/STATUS.md` when you finish a piece of work. Write it as it will read once the change is merged: never say that something isn't committed yet, because the commits are the project owner's. When you fix something it lists as open, take it off the list.

## Checks and testing

Run `npm run check` from the project root before calling any work finished, and fix what it finds until it passes. It runs Prettier, ESLint, ruff, ty and gitleaks, then `npm test`, and fails if any of them fails. Fix the code, never the rules: don't turn a rule off, add an `eslint-disable`, `noqa` or `type: ignore`, or lower a threshold. If a rule doesn't suit the project, ask the project owner first.

- `npm run check:quick` runs the same checks without the end-to-end tests, for quick feedback while working. It doesn't replace `npm run check`.
- `npm run format` fixes the formatting.
- gitleaks must be installed on the computer: `winget install Gitleaks.Gitleaks` on Windows, `brew install gitleaks` on a Mac.
- CI runs gitleaks, then `npm run check`, on every push. When it fails, its Playwright report is attached to the run.
- A git pre-commit hook (lefthook) formats the staged files, then runs the linters, type checkers and gitleaks. If it stops a commit, fix what it found and commit again; don't skip it.
- In Claude Code, a hook runs `npm run check:quick` when you finish a turn and sends you any failure to fix, and another blocks any change to `.env`, which holds this computer's secrets.

`npm test` is part of `npm run check`. It runs the type check, the backend unit tests (pytest) and the frontend unit tests (Vitest), both of which fail below 80% coverage, then the end-to-end tests (Playwright), ends with a summary, and exits with an error if any of them failed. It takes about two minutes on 10 cores, and uses its own temporary databases. It picks the number of end-to-end workers from the machine's cores and memory. `ACCOUNTABLE_TEST_WORKERS=2 npm test` sets it by hand.

A test that fails and then passes on a rerun is flaky, and isn't done with. If the change touches it, find and fix the race. If not, record it in `docs/STATUS.md` with the test's name and its error. Read the error before running again: the next run replaces `playwright-report/`.

Pytest and Playwright refuse to start on their own, because `npm test` is what sets up those databases.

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

Update `docs/STATUS.md` when you finish a piece of work

## Testing

Run `npm test` from the project root before calling any work finished, and fix failures until it passes.

It runs the type check, the backend unit tests (pytest), the frontend unit tests (Vitest) and the end-to-end tests (Playwright), ends with a summary, and exits with an error if any of them failed. It takes about two minutes on 10 cores, and uses its own temporary databases. It picks the number of end-to-end workers from the machine's cores and memory. `ACCOUNTABLE_TEST_WORKERS=2 npm test` sets it by hand.

Pytest and Playwright refuse to start on their own, because `npm test` is what sets up those databases.

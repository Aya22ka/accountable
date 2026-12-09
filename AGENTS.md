# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/intent.md`: what we're building
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

Update `docs/STATUS.md` when you finish a piece of work

## Testing

Run `npm test` before saying a piece of work is done. It runs the frontend unit tests (Vitest), the backend tests (pytest) and the end-to-end tests (Playwright, on the installed Chrome), all at once in about 30 seconds, every suite even if another fails, and exits with an error if any test failed. `npm test -- --serial` runs them one after another with live output. One suite on its own: `npm run test:frontend`, `npm run test:backend` or `npm run test:e2e`.

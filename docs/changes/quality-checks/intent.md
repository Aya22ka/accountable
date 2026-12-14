# Intent: quality checks

## What's wanted

One command, `npm run check`, that runs every quality check this project keeps and fails if any of them fails:

- Prettier and ESLint for the frontend, using the recommended TypeScript, React Hooks and accessibility rules
- `ruff format` and `ruff check` for the backend
- A maximum cyclomatic complexity of 15 per function, using ESLint's `complexity` rule and ruff's `C901` rule
- `tsc` for the frontend and `ty` for the backend
- gitleaks across the repo, allowing the git-ignored `.env`
- `npm test`, with unit test coverage of at least 80%

`npm run check:quick` runs the same checks without the end-to-end tests. `npm run format` fixes the formatting.

Everything the checks find is fixed, without weakening any rule. If a rule doesn't suit this project, the project owner is asked first. `AGENTS.md` tells agents to run `npm run check`.

Three hooks run the checks without anyone having to remember:

- A lefthook pre-commit hook that formats the staged files, then runs lint, types and gitleaks. It skips the tests, so that it stays quick.
- A Claude Code hook that runs `npm run check:quick` when the agent finishes a turn and sends any failure back to it to fix. It blocks once and then lets the agent stop, so it can't loop forever.
- A Claude Code hook that blocks any edit to `.env`.

CI runs the same checks on GitHub: `.github/workflows/ci.yml`, with one job named `check` that runs on every push to any branch. It installs gitleaks and runs it across the repo first, so a leaked secret fails the run straight away. Then it installs Node and uv, and runs `npm run check` with the Google Chrome already on GitHub's runner. If it fails, it uploads the Playwright report. It adds no secrets. `astral-sh/setup-uv` has no major version tags, so it's pinned to its latest release, and installs the latest uv.

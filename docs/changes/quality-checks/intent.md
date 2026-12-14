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

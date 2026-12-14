# Plan: quality checks

The intent is in `intent.md`. `docs/spec.md` describes the checks under Testing, Checks, and the Commands table.

## Files that change

| File | Change |
|---|---|
| `package.json`, `package-lock.json` | `check`, `check:quick` and `format` scripts. ESLint 9 and its plugins, Prettier, and TypeScript 6 for ESLint's parser |
| `frontend/package.json` | `@vitest/coverage-v8` |
| `pyproject.toml`, `uv.lock` | ruff, ty and pytest-cov, with their settings and the 80% coverage floor |
| `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `.gitleaks.toml` | New: each tool's settings |
| `frontend/vite.config.ts` | Coverage settings and the 80% floor |
| `scripts/check.mjs` | New: runs the checks side by side, then `npm test`, and ends with a table |
| `scripts/test.mjs` | Coverage on both unit test runs, the frontend's own `tsc`, and `--unit` for `check:quick` |
| `AGENTS.md`, `docs/TECH_STACK.md`, `docs/spec.md`, `docs/STATUS.md` | Describe the checks |
| Code across `frontend/`, `e2e/`, `scripts/` and `backend/` | Formatted, and fixed for what the checks find |
| New unit tests in `frontend/src` | Bring the frontend's coverage from about 56% to at least 80% |
| `lefthook.yml`, `package.json` | New: the pre-commit hook, and `prepare` to install it |
| `.claude/settings.json` | The Stop and PreToolUse hooks |
| `scripts/check-on-stop.mjs`, `scripts/protect-env.mjs` | New: the two Claude Code hooks, with unit tests |
| `.github/workflows/ci.yml` | New: the CI job |
| `playwright.config.ts`, `scripts/test.mjs` | Playwright's HTML report, one folder for each Playwright run, for CI to upload |

## Order

1. Install the tools and write their settings.
2. Apply the formatters, which change only layout.
3. Fix the ESLint, ruff and ty findings by changing the code, never the rules. Refactor functions over the complexity limit into short functions with one purpose.
4. Add frontend unit tests for the pages, the board, the charts and the shell, testing what the user sees and does.
5. Fix the tests that fail on Windows.
6. Run `npm run check` until it passes.

## Decisions

- **Scope of the frontend checks:** Prettier and ESLint also cover `e2e/` and `scripts/`, the project's other TypeScript and JavaScript. The React Hooks and accessibility rules cover only `frontend/src`, because Playwright's fixtures call their callback `use`, which those rules take for a React hook.
- **TypeScript 6 at the root:** `typescript-eslint` can't read TypeScript 7, which has no JavaScript API yet. The type check keeps using the frontend's TypeScript 7.
- **Line width:** 120 characters for both Prettier and ruff, close to how the code was already written, so the formatting diff stays small.
- **Line endings:** Prettier keeps each file's existing line endings, because git on Windows checks files out with CRLF.
- **gitleaks** scans both the git history and the files on disk. It skips `.env` and the installed Python packages in `.venv`. It's installed on the computer, because it isn't an npm or Python package.
- **Coverage:** 80% on lines, statements, functions and branches, for `frontend/src` and `backend/accountable`. The end-to-end tests aren't counted.
- **Pre-commit scope:** the linters read only the staged files, but `tsc` and ty read the whole frontend or backend, since a change in one file can break another. Each runs only when files of its kind are staged.
- **Stop hook loop guard:** Claude Code marks a stop that follows a blocked one with `stop_hook_active`, and the hook lets those through. It also skips the run when the files, hashed the way git would commit them, match the last run that passed, so a turn that only answers a question doesn't wait a minute.
- **`.env` guard:** the file tools are blocked on any file named `.env`. Shell commands are blocked when they name `.env` at all, reading included, because telling a harmless command from one that changes the file isn't reliable. The hook scripts live in `scripts/` so that Vitest runs their tests.
- **CI versions:** `actions/checkout`, `actions/setup-node` and `actions/upload-artifact` use their `v7` major tags, and `astral-sh/setup-uv` is pinned to `v10.4.2`, its latest release. gitleaks is downloaded from its releases at 8.30.1, the version used locally, and checked against its SHA-256, since its own action needs a licence key for organisations. Node is 26, as on the development machine.
- **Playwright's report:** `npm test` deletes its temporary folder, so the HTML report is written to `playwright-report/` in the repo instead. The end-to-end and speed tests are two Playwright runs, and each empties its report's folder first, so each has a folder of its own.

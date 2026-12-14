import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/",
      "**/dist/",
      ".venv/",
      "test-results/",
      "playwright-report/",
      "course/",
      "community_contributions/",
      "docs/",
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  // React's rules apply to the React app. Elsewhere, Playwright's fixtures name their callback "use".
  { files: ["frontend/src/**/*.{ts,tsx}"], ...reactHooks.configs.flat.recommended },
  { files: ["frontend/src/**/*.{ts,tsx}"], ...jsxA11y.flatConfigs.recommended },
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: { complexity: ["error", 15] },
  },
  prettier,
);

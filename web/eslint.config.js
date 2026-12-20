// ESLint (D12: lint per language). Type-aware rules from typescript-eslint,
// React's hook rules, and one rule of our own: no rounding in React (D7 R2).
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

// Rounding belongs to Go (D7 R2: the API sends every number ready to show;
// React only turns values into text). These would round in the browser.
const noRounding = [
  ...["round", "floor", "ceil", "trunc", "fround"].map((property) => ({
    object: "Math",
    property,
    message: "No rounding in React (D7 R2): show the `shown` text the API sends.",
  })),
  ...["toFixed", "toPrecision"].map((property) => ({
    property,
    message: "No rounding in React (D7 R2): show the `shown` text the API sends.",
  })),
];

export default defineConfig(
  {
    ignores: [
      "dist/",
      "src/**/*.gen.ts",
      "src/**/*.gen.css",
      "src/**/*.gen.json",
      "playwright-report/",
      "test-results/",
      "e2e/.auth/",
    ],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  reactHooks.configs.flat["recommended-latest"],
  {
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        // The settings files are checked with tsconfig.node.json's options.
        projectService: {
          allowDefaultProject: [
            "vite.config.ts",
            "eslint.config.js",
            "scripts/gen-tokens.ts",
            "scripts/gen-icons.ts",
            "scripts/speed-budget.ts",
          ],
          defaultProject: "tsconfig.node.json",
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "no-restricted-properties": ["error", ...noRounding],
      // Numbers in template text are fine (`Day ${n}`): they're whole.
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
    },
  },
  {
    files: ["vite.config.ts", "eslint.config.js", "scripts/gen-tokens.ts", "scripts/gen-icons.ts"],
    languageOptions: { globals: globals.node },
  },
  {
    // The browser tests (phase 30) run in Node and drive a real browser. Playwright's fixtures call a
    // function named `use`, which React's hook rules would take for a hook.
    files: ["e2e/**/*.ts"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      "react-hooks/rules-of-hooks": "off",
      "react-hooks/exhaustive-deps": "off",
    },
  },
  {
    // The one rounding the web app may do: a colour channel to a whole number
    // in the design tools (a hex value is whole). No number a page shows.
    files: ["src/design/tools/contrast.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        ...noRounding.filter((rule) => rule.property !== "round"),
      ],
    },
  },
);

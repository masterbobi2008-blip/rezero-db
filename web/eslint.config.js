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
  { ignores: ["dist/", "src/**/*.gen.ts"] },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  reactHooks.configs.flat["recommended-latest"],
  {
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        // The settings files are checked with tsconfig.node.json's options.
        projectService: {
          allowDefaultProject: ["vite.config.ts", "eslint.config.js"],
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
    files: ["vite.config.ts", "eslint.config.js"],
    languageOptions: { globals: globals.node },
  },
);

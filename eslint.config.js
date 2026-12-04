// @ts-check
import { defineConfig } from "eslint/config";
import eslint from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";
import eslintReact from "@eslint-react/eslint-plugin";
import reactHooks from "eslint-plugin-react-hooks";
import eslintPluginPrettierRecommended from "eslint-plugin-prettier/recommended";

export default defineConfig(
  {
    ignores: [
      "**/archive/**",
      "**/coverage/**",
      "**/dist/**",
      "**/node_modules/**",
      "**/package-lock.json",
      "**/.DS_Store",
      "**/.vscode",
      "tsconfig.build.tsbuildinfo",
    ],
  },
  eslint.configs.recommended,
  {
    name: "TypeScript and React",
    files: ["**/*.{ts,tsx}"],
    extends: [tseslint.configs.recommended, eslintReact.configs["recommended-typescript"]],
    rules: {
      "@typescript-eslint/no-non-null-assertion": "off",
      "@typescript-eslint/ban-ts-comment": "off",
      "@typescript-eslint/no-explicit-any": "off",
    },
  },
  {
    name: "JavaScript",
    files: ["**/*.{js,jsx}"],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    name: "JavaScript React",
    files: ["**/*.jsx", "tests/context/ExampleForm.mjs"],
    extends: [eslintReact.configs.recommended],
    languageOptions: {
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
      globals: globals.browser,
    },
  },
  {
    name: "React Hooks",
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx}"],
    plugins: {
      // exclude unused preset configs to avoid ESLint plugin type incompatibility.
      "react-hooks": {
        meta: reactHooks.meta,
        rules: reactHooks.rules,
      },
    },
    rules: {
      // disable duplicate rules in favor of the official React Hooks plugin.
      "@eslint-react/rules-of-hooks": "off",
      "@eslint-react/exhaustive-deps": "off",

      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
    },
  },
  {
    name: "MDX Hydration API",
    files: ["src/csr/hydrateLazy.tsx", "src/csr/hydrateAsync.tsx"],
    rules: {
      // preserve the public hydration API naming convention.
      "react-hooks/rules-of-hooks": "off",
    },
  },
  {
    name: "Idle Callback Polyfill",
    files: ["src/csr/idle-callback-polyfill.js"],
    languageOptions: {
      sourceType: "script",
      globals: globals.browser,
    },
  },
  // enables Prettier as an ESLint rule and disables conflicting ESLint rules
  eslintPluginPrettierRecommended,
);

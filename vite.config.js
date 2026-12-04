import { defineConfig } from "vite";
import { configDefaults, coverageConfigDefaults } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import { version as reactVersion } from "react";

const isReact18 = reactVersion.startsWith("18.");

/// <reference types="vitest" />
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest-setup-tests.js"],
    include: ["tests/**/*.spec.ts?(x)"],
    exclude: [...configDefaults.exclude, ...(isReact18 ? ["tests/**/*.react19.*"] : [])],
    poolOptions: {
      vmThreads: {
        memoryLimit: "1 MB",
      },
    },
    coverage: {
      provider: "v8",
      reporter: [
        ["lcov", { projectRoot: "./src" }],
        ["json", { file: "coverage.json" }],
        "text",
      ],
      thresholds: {
        lines: 100,
        functions: 100,
        branches: 100,
        statements: 100,
      },
      exclude: [
        "archive",
        "tests",
        "**/types.ts",
        "**/*.d.ts",
        // type-only bridge for React 18 and 19 JSX compatibility
        "src/lib/mdx-types.ts",
        "src/csr/idle-callback-polyfill.js",
        ...coverageConfigDefaults.exclude,
      ],
    },
  },
});

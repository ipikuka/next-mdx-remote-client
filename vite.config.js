import { availableParallelism } from "node:os";
import { defineConfig } from "vite";
import { configDefaults, coverageConfigDefaults } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import { version as reactVersion } from "react";

const isReact18 = reactVersion.startsWith("18.");
const esmTests = "tests/**/*esm*.spec.ts?(x)";
const excluded = [...configDefaults.exclude, ...(isReact18 ? ["tests/**/*.react19.*"] : [])];

/// <reference types="vitest" />
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    // More workers make the slow SICF tests reach their timeout, and save only a few seconds.
    // Smaller machines, such as the ones of CI, keep the default of Vitest.
    maxWorkers: Math.min(4, Math.max(1, availableParallelism() - 1)),
    setupFiles: ["./vitest-setup-tests.js"],
    poolOptions: {
      vmThreads: { memoryLimit: "1 MB" },
    },
    projects: [
      {
        extends: true,
        test: {
          name: "esm",
          pool: "vmThreads",
          include: [esmTests],
          exclude: excluded,
        },
      },
      {
        extends: true,
        test: {
          name: "rest",
          pool: "forks",
          include: ["tests/**/*.spec.ts?(x)"],
          exclude: [...excluded, esmTests],
        },
      },
    ],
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
      include: ["src/**/*.ts?(x)"],
      exclude: [
        "archive",
        "tests",
        "**/types.ts",
        "**/*.d.ts",
        "src/lib/mdx-types.ts",
        // type-only bridge for React 18 and 19 JSX compatibility
        "tests/**",
        "**/*.spec.ts?(x)",
        ...coverageConfigDefaults.exclude,
      ],
    },
  },
});

// Mutation testing for pure map and noise logic. On demand only: `pnpm mutate`.
// It is slow, so it is not in CI and not in the Stop hook.
// Scope: pure modules (no React, no DOM, no fetch) that have node:test tests next to them.
// The tests use node:test, so Stryker runs them through the command runner.
// noise-grid-gl-math.test.mjs is left out: it reads a pyproj fixture from the gitignored _agent/ folder.
// To try one file: `pnpm mutate --mutate lib/map/compass-tap.ts`.
// Add a module here only when it is pure and has a test file.
const config = {
  testRunner: "command",
  commandRunner: {
    command:
      "node --test lib/map/noise-cell-reader.test.mjs lib/map/noise-local.test.mjs lib/map/compass-tap.test.mjs lib/map/noise-levels.test.mjs",
  },
  mutate: ["lib/map/noise-cell-reader.ts", "lib/map/compass-tap.ts", "lib/map/noise-levels.ts"],
  coverageAnalysis: "off",
  ignorePatterns: [".next", "public", "data", "doc", "_agent", "tmp-browser-debug", ".git", ".stryker-tmp", "reports"],
  reporters: ["clear-text", "progress", "html"],
  htmlReporter: { fileName: "reports/mutation/index.html" },
  tempDirName: ".stryker-tmp",
  cleanTempDir: true,
  concurrency: 4,
  timeoutMS: 15000,
  // No threshold fails the run yet: this is a report to read, not a gate.
  thresholds: { high: 80, low: 60, break: null },
}

export default config

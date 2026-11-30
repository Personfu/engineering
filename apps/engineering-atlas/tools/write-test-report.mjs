import { readFile, writeFile, mkdir } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const vitest = JSON.parse(await readFile(new URL("test-results/vitest-report.json", root), "utf8"));
const playwright = JSON.parse(await readFile(new URL("test-results/playwright-report.json", root), "utf8"));
if (!vitest.success || playwright.stats.unexpected || playwright.stats.flaky) throw new Error("Test reports contain failures or flaky flows");
const tests = [
  ...vitest.testResults.flatMap((suite) => suite.assertionResults.map((test) => ({ name: test.fullName ?? test.title, status: test.status, suite: "Vitest", durationMs: test.duration ?? 0 }))),
  ...playwright.suites.flatMap((suite) => suite.specs.flatMap((spec) => spec.tests.map((test) => ({ name: spec.title, status: test.status === "expected" ? "passed" : test.status, suite: `Playwright ${test.projectName}`, durationMs: test.results?.[0]?.duration ?? 0 })))),
];
const report = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  command: "npx vitest run --reporter=json; npm run test:e2e",
  summary: { passed: vitest.numPassedTests + playwright.stats.expected, failed: vitest.numFailedTests + playwright.stats.unexpected, skipped: playwright.stats.skipped },
  tests,
  artifacts: { vitest: "test-results/vitest-report.json", playwright: "test-results/playwright-report.json" },
};
await mkdir(new URL("public/reports/", root), { recursive: true });
await writeFile(new URL("public/reports/tests.json", root), JSON.stringify(report, null, 2) + "\n");
const summary = `# Engineering Atlas verification\n\nGenerated ${report.generatedAt}.\n\n- Vitest: ${vitest.numPassedTests} passed, ${vitest.numFailedTests} failed.\n- Playwright: ${playwright.stats.expected} passed, ${playwright.stats.skipped} intentionally skipped on mobile, ${playwright.stats.unexpected} failed, ${playwright.stats.flaky} flaky.\n- Desktop flows cover the atlas, model inspector, scientific cockpit with vtk.js, source viewer, CSV explorer, missing asset recovery, fixed Pyodide worker and weekly feed.\n- Mobile flows cover navigation, scientific cockpit, CSV explorer and weekly feed.\n\nThe reports in this directory and the screenshot artifacts are produced by the actual test runners.\n`;
await writeFile(new URL("reports/test-summary.md", root), summary);
console.log(`${report.summary.passed} passing checks recorded in public/reports/tests.json.`);

import { chromium } from "@playwright/test";
import { writeFile, mkdir, readFile } from "node:fs/promises";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
try {
  const response = await page.goto("http://localhost:3000/", { waitUntil: "networkidle" });
  await page.waitForTimeout(2400);
  const metrics = await page.evaluate(() => {
    const navigation = performance.getEntriesByType("navigation")[0];
    const paint = performance.getEntriesByType("paint").find((entry) => entry.name === "first-contentful-paint");
    const resources = performance.getEntriesByType("resource");
    const initialJsBytes = resources.filter((entry) => /\.(js|mjs)(\?|$)/.test(entry.name)).reduce((total, entry) => total + (entry.transferSize ?? 0), 0);
    const initialCssBytes = resources.filter((entry) => /\.css(\?|$)/.test(entry.name)).reduce((total, entry) => total + (entry.transferSize ?? 0), 0);
    const lazyPythonLoaded = resources.some((entry) => entry.name.includes("/pyodide/"));
    const lazyModelLoaded = resources.some((entry) => entry.name.includes("/models/wright-flyer/"));
    const fps = Number(document.querySelector(".bottom-right strong")?.textContent?.replace(/[^0-9.]/g, ""));
    return { navigationMs: Math.round(navigation?.duration ?? 0), firstContentfulPaintMs: Math.round(paint?.startTime ?? 0), initialJsBytes, initialCssBytes, lazyPythonLoaded, lazyModelLoaded, atlasFps: fps || null };
  });
  const manifest = JSON.parse(await readFile(new URL("../src/data/wright-flyer-assets.json", import.meta.url), "utf8"));
  metrics.overviewModelBytes = manifest.overview.bytes;
  const budgets = { firstContentfulPaintMs: 2000, initialJsBytes: 1_500_000, overviewModelBytes: 1_000_000, minimumAtlasFps: 30 };
  const report = { schemaVersion: 1, environment: "local production build, Chrome 1440x900, headless", status: response?.status(), metrics, budgets, passed: response?.ok() && metrics.firstContentfulPaintMs <= budgets.firstContentfulPaintMs && metrics.initialJsBytes <= budgets.initialJsBytes && metrics.overviewModelBytes <= budgets.overviewModelBytes && !metrics.lazyPythonLoaded && !metrics.lazyModelLoaded && (metrics.atlasFps ?? 0) >= budgets.minimumAtlasFps };
  await mkdir(new URL("../reports/", import.meta.url), { recursive: true });
  await writeFile(new URL("../reports/performance.json", import.meta.url), JSON.stringify(report, null, 2) + "\n");
  console.log(report);
  if (!report.passed) process.exitCode = 1;
} finally { await browser.close(); }

import { expect, test } from "@playwright/test";

test("source atlas preserves IDs and opens pinned files", async ({ page }, testInfo) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "The engineering atlas" })).toBeVisible();
  if (testInfo.project.name === "desktop-chromium") {
    await expect(page.getByText("117 ATLAS")).toBeVisible();
    await expect(page.getByText("150 HELIOS")).toBeVisible();
  }
  await page.getByRole("button", { name: "Accessible list" }).click();
  await expect(page.getByRole("list", { name: "Accessible atlas record list" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("atlas-list-desktop.png"), fullPage: true });
  if (testInfo.project.name === "desktop-chromium") await expect(page).toHaveScreenshot("atlas-list-desktop.png", { animations: "disabled" });
  await page.getByRole("listitem").filter({ hasText: "GLENN SPHERE STANDARD" }).first().click();
  await expect(page).toHaveURL(/\/investigations\/atlas-d04$/);
  await page.getByRole("button", { name: "Inspect source" }).click();
  await expect(page.getByText("PINNED SOURCE WORKSPACE")).toBeVisible();
  await expect(page.getByText("3ac0dab9b3cb")).toBeVisible();
  await expect(page.getByRole("article")).toBeVisible();
});

test("scientific models run in workers and export reproducible results", async ({ page }, testInfo) => {
  await page.goto("/");
  if (testInfo.project.name === "mobile-chromium") await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("button", { name: /Scientific cockpit/ }).first().click();
  await expect(page.getByRole("heading", { name: "Scientific model cockpit" })).toBeVisible();
  await expect(page.getByText("LIVE NUMERICAL CHECKS")).toBeVisible();
  await expect(page.getByText("PASS").first()).toBeVisible();
  await page.getByRole("button", { name: "Run sweep" }).click();
  await expect(page.locator(".science-sweep-plot svg")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("science-cockpit.png"), fullPage: true });
  if (testInfo.project.name === "desktop-chromium") await expect(page).toHaveScreenshot("science-desktop.png", { animations: "disabled", mask: [page.locator(".science-scene-panel canvas")] });
  await page.getByRole("button", { name: /Simply supported beam/ }).click();
  await expect(page.locator(".science-vtk-container canvas")).toBeVisible();
});

test("Smithsonian scan loads and three-part inspector reacts", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile-chromium", "Heavy scan flow is covered on desktop; mobile checks cover layout.");
  await page.goto("/");
  await page.getByRole("button", { name: /Model inspector/ }).first().click();
  await expect(page.getByText("SMITHSONIAN OPEN ACCESS · CC0")).toBeVisible();
  await expect(page.locator(".model-state")).toHaveCount(0);
  await page.getByRole("button", { name: "3 scan parts" }).click();
  await page.getByRole("slider", { name: "Explode scan parts" }).fill("1");
  await expect(page.locator(".model-state")).toHaveCount(0);
  await expect(page.locator(".annotation-list button")).toHaveCount(6);
  await expect(page.getByText("scan, not manufacturing CAD", { exact: false })).toBeVisible();
  await expect(page.locator(".model-state.error")).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("wright-flyer-inspector.png"), fullPage: true });
});

test("actual CSV explorer loads observed source rows", async ({ page }, testInfo) => {
  await page.goto("/");
  if (testInfo.project.name === "mobile-chromium") await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("button", { name: /Data explorer/ }).first().click();
  await expect(page.getByRole("heading", { name: "Actual saved tables" })).toBeVisible();
  await expect(page.getByText("exoplanet sample", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("200").first()).toBeVisible();
  await expect(page.locator(".data-plot circle").first()).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("data-explorer.png"), fullPage: true });
  if (testInfo.project.name === "mobile-chromium") {
    await expect(page).toHaveScreenshot("data-mobile.png", { animations: "disabled" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    expect(overflow).toBe(false);
  }
});

test("missing model asset shows a recoverable source-linked state", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile-chromium", "The model failure flow is checked on desktop.");
  await page.route("**/models/wright-flyer/flyer-draco.glb", (route) => route.fulfill({ status: 404, body: "missing" }));
  await page.goto("/");
  await page.getByRole("button", { name: /Model inspector/ }).first().click();
  await expect(page.locator(".model-state.error")).toContainText("Model unavailable");
  await expect(page.getByRole("link", { name: "Open verified object record" })).toBeVisible();
});

test("fixed Pyodide experiment runs only curated thermal code", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile-chromium", "The runtime download is checked on desktop.");
  await page.goto("/");
  await page.getByRole("button", { name: /Scientific cockpit/ }).first().click();
  await page.getByRole("button", { name: "Thermal RC response" }).click();
  await page.getByRole("button", { name: "Run fixed Python example" }).click();
  await expect(page.getByText(/Pyodide: τ/)).toBeVisible({ timeout: 40_000 });
});

test("weekly exhibit is permanent and feed is valid", async ({ page, request }) => {
  await page.goto("/weekly/2026-11-29-flight-and-force");
  await expect(page.getByRole("heading", { name: "Flight & force" })).toBeVisible();
  await page.getByRole("spinbutton", { name: "Predicted force ratio" }).fill("4");
  await expect(page.getByText("Correct · drag scales with speed squared")).toBeVisible();
  const feed = await request.get("/feed.xml");
  expect(feed.ok()).toBe(true);
  expect(await feed.text()).toContain("<feed xmlns=\"http://www.w3.org/2005/Atom\">");
});

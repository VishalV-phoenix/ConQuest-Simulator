import { test, expect } from "@playwright/test";

const SIMULATORS = [
  {
    name: "Traditional System Design",
    path: "/simulators/system-design/",
    totalStages: 13,
    correctOptionMatcher: /Run several app servers behind a/i,
    expectedGlossaryCount: "13"
  },
  {
    name: "AI System Design",
    path: "/simulators/ai-system-design/",
    totalStages: 18,
    correctOptionMatcher: /Put an app server/i,
    expectedGlossaryCount: "9"
  }
];

for (const sim of SIMULATORS) {
  test(`${sim.name}: loads cleanly, completes Stage 1, and preserves progress on reload`, async ({ page }) => {
    const consoleErrors = [];
    const pageErrors = [];
    const failedRequests = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });
    page.on("response", (res) => {
      if (res.status() >= 400) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto(sim.path, { waitUntil: "networkidle" });

    // Dismiss auto-started tour cleanly via Skip
    const skipBtn = page.getByRole("button", { name: "Skip" });
    await expect(skipBtn).toBeVisible();
    await skipBtn.click();
    await expect(page.locator("#tour-card")).toHaveCount(0);

    // Stage 1: Start Simulation -> incident popup -> Choose a Fix -> answer -> Apply Fix -> Continue
    await page.getByRole("button", { name: "Start Simulation" }).click();

    const chooseFixBtn = page.getByRole("button", { name: "Choose a Fix" });
    await expect(chooseFixBtn).toBeVisible({ timeout: 10_000 });
    await chooseFixBtn.click();

    const correctBtn = page.locator(".option-btn", { hasText: sim.correctOptionMatcher });
    await expect(correctBtn).toBeVisible();
    await correctBtn.click();

    const applyFixBtn = page.getByRole("button", { name: "Apply Fix to Architecture" });
    await expect(applyFixBtn).toBeVisible();
    await applyFixBtn.click();

    const continueBtn = page.getByRole("button", { name: "Continue to Next Stage" });
    await expect(continueBtn).toBeVisible({ timeout: 10_000 });
    await continueBtn.click();

    await expect(page.locator("#stage-progress-label .stage-label-long")).toHaveText(
      `Stage 2 of ${sim.totalStages}`
    );
    await expect(page.locator("#glossary-count")).toHaveText(sim.expectedGlossaryCount);

    // Reload and confirm Stage 2 + Glossary count survive reload (and tour does not reappear)
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("#stage-progress-label .stage-label-long")).toHaveText(
      `Stage 2 of ${sim.totalStages}`
    );
    await expect(page.locator("#glossary-count")).toHaveText(sim.expectedGlossaryCount);
    await expect(page.locator("#tour-card")).toHaveCount(0);

    expect(consoleErrors, "console errors").toEqual([]);
    expect(pageErrors, "page errors").toEqual([]);
    expect(failedRequests, "failed HTTP requests").toEqual([]);
  });
}

test("Homepage & DBMS: loads cleanly with preview + PDF, completes Lab 1, and preserves progress", async ({ page }) => {
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  page.on("response", (res) => {
    if (res.status() >= 400) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator('#simulators a[href="/simulators/dbms/"]')).toBeVisible();
  await expect(page.locator('#simulators img[src="/assets/preview/dbms.webp"]')).toBeVisible();
  await expect(page.locator('#pdfs a[href="/assets/downloads/dbms_overview.pdf"]')).toBeVisible();

  await page.locator('#simulators a[href="/simulators/dbms/"]').click();
  await page.waitForLoadState("networkidle");

  const pdfHref = await page.locator("#btn-overview-pdf").getAttribute("href");
  expect(pdfHref).toBe("/assets/downloads/dbms_overview.pdf");
  const pdfRes = await page.request.get(pdfHref);
  expect(pdfRes.status()).toBe(200);

  // Complete Lab 1 guided lesson
  await page.getByRole("button", { name: "Start transfer" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.locator(".option-btn", { hasText: /100 is missing/i }).click();
  await page.getByRole("button", { name: "Turn on atomicity" }).click();
  await page.getByRole("button", { name: "Run UNDO from log" }).click();
  await page.getByRole("button", { name: "Next" }).click();

  await expect(page.locator("#glossary-count")).toHaveText("7");
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator("#glossary-count")).toHaveText("7");

  await page.locator("#btn-labs-menu").click();
  await expect(page.locator('.labs-menu-item:has-text("1. Bank transfer") .is-done')).toHaveText("Done");

  expect(consoleErrors, "console errors").toEqual([]);
  expect(pageErrors, "page errors").toEqual([]);
  expect(failedRequests, "failed HTTP requests").toEqual([]);
});

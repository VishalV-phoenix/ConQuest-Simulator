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

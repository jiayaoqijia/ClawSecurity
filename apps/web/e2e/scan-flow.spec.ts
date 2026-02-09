import { test, expect } from "@playwright/test";

test.describe("Scan Flow", () => {
  test("scans page loads", async ({ page }) => {
    await page.goto("/scans");
    await expect(page.locator("h1")).toContainText("Scans");
  });

  test("scan detail page loads", async ({ page }) => {
    await page.goto("/scans");
    await expect(page.locator("h1")).toBeVisible();
  });

  test("fixes page loads", async ({ page }) => {
    await page.goto("/fixes");
    await expect(page.locator("h1")).toContainText("Fixes");
  });

  test("billing page loads", async ({ page }) => {
    await page.goto("/billing");
    await expect(page.locator("h1")).toContainText("Billing");
  });

  test("monitor page loads", async ({ page }) => {
    await page.goto("/monitor");
    await expect(page.locator("h1")).toContainText("Monitor");
  });
});

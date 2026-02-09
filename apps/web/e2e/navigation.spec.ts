import { test, expect } from "@playwright/test";

test.describe("Navigation", () => {
  test("homepage loads", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/ClawSecurity/);
  });

  test("dashboard page has title", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toContainText("Dashboard");
  });

  test("sidebar navigation links work", async ({ page }) => {
    await page.goto("/");
    const sidebar = page.locator("aside");
    await expect(sidebar.getByText("Scans")).toBeVisible();
    await sidebar.getByText("Scans").click();
    await expect(page).toHaveURL(/\/scans/);
  });

  test("settings page loads", async ({ page }) => {
    await page.goto("/settings");
    await expect(page.locator("h1")).toContainText("Settings");
  });

  test("integrations page loads", async ({ page }) => {
    await page.goto("/integrations");
    await expect(page.locator("h1")).toContainText("Integrations");
  });
});

import { expect, test } from "@playwright/test";

test("home page shows the REA heading", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "REA" })).toBeVisible();
});

test("home page has the REA title", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/REA/);
});

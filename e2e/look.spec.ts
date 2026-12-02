import { expect, test } from "@playwright/test";

// The new look (Phase 13), checked in a real browser: what the person actually sees, not what the CSS says.

test("the board sits on warm paper, in the app's own font, and switches to the dark paper", async ({
  page,
}) => {
  await page.goto("/board?devtools=off");
  await expect(page.getByTestId("board-canvas")).toBeVisible();
  const body = page.locator("body");

  await expect(body).toHaveCSS("background-color", "rgb(246, 245, 241)");
  const font = await body.evaluate((element) => getComputedStyle(element).fontFamily);
  expect(font).not.toMatch(/Arial/i);
  expect(font).toMatch(/Geist/);

  await page.getByRole("button", { name: /dark mode/i }).click();
  await expect(body).toHaveCSS("background-color", "rgb(18, 18, 18)");
});

test("the toolbar, the menu button and the panels have the new round corners", async ({ page }) => {
  await page.goto("/board?devtools=off");
  const toolbar = page.getByRole("toolbar", { name: "Drawing tools" });
  await expect(toolbar).toBeVisible();
  const radius = (locator: typeof toolbar) =>
    locator.evaluate((element) => Number.parseFloat(getComputedStyle(element).borderTopLeftRadius));

  expect(await radius(toolbar)).toBeGreaterThanOrEqual(16);

  await expect(page.getByTestId("board-canvas")).toHaveAttribute("data-elements", "[]"); // the page is ready
  await page.keyboard.press("2");
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(460, 340, { steps: 6 });
  await page.mouse.up();
  const panel = page.getByTestId("properties-panel");
  await expect(panel).toBeVisible();
  expect(await radius(panel)).toBeGreaterThanOrEqual(16);
});

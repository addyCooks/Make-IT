import { expect, test } from "@playwright/test";

test("home page shows the REA heading", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "REA" })).toBeVisible();
});

test("home page has the REA title", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/REA/);
});

test("the landing page says what REA is and leads to the board", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Inspired by Excalidraw").first()).toBeVisible();
  const open = page.getByTestId("open-board").first();
  await expect(open).toBeVisible();
  await open.click();
  await expect(page).toHaveURL(/\/board$/);
  await expect(page.getByTestId("board-canvas")).toBeVisible();
});

test("the landing page explains the three standout features, each with a picture that loads", async ({
  page,
}) => {
  await page.goto("/");
  const features = page.getByTestId("feature");
  await expect(features).toHaveCount(3);
  await expect(features.getByRole("heading", { level: 2 })).toHaveText([
    "Practice a system design interview",
    "Turn a diagram into code",
    "Branch your board like code",
  ]);
  for (let i = 0; i < 3; i++) {
    const feature = features.nth(i);
    await feature.scrollIntoViewIfNeeded();
    const picture = feature.locator("img");
    await expect(picture).toHaveAttribute("alt", /.{20,}/); // a real description, not just a word
    await expect
      .poll(() =>
        picture.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth),
      )
      .toBeGreaterThan(300);
    expect((await feature.innerText()).length).toBeGreaterThan(120); // and some words besides the picture
  }
});

test("someone who asked for less motion gets still pictures, not animations", async ({
  browser,
}) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/");
  const pictures = page.getByTestId("feature").locator("img");
  await expect(pictures).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    await pictures.nth(i).scrollIntoViewIfNeeded();
    await expect
      .poll(() => pictures.nth(i).evaluate((image: HTMLImageElement) => image.currentSrc))
      .toMatch(/-poster\.png$/);
  }
  await context.close();
});

test("on a phone the landing page fits the screen without sideways scrolling", async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByTestId("feature")).toHaveCount(3);
  const widths = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    screen: document.documentElement.clientWidth,
  }));
  expect(widths.page).toBeLessThanOrEqual(widths.screen);
  await context.close();
});

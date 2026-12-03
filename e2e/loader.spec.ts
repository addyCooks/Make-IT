import { expect, test, type Browser, type Page } from "@playwright/test";
import { createUser, signInAs, type TestUser } from "./support/accounts";
import { seedInterview } from "./support/interviews";

// The website's loading screens use one animation (public/loader.json), played by lottie-web, instead of the words
// "Loading…". Checked in a real browser, with the pretend Supabase slowed down so the loader stays on screen.

/** Makes the pretend database answer this kind of request after `ms` milliseconds. */
async function slow(page: Page, pattern: string, ms: number) {
  await page.route(pattern, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    await route.continue();
  });
}

async function signedIn(
  browser: Browser,
  user: TestUser,
  reducedMotion: "reduce" | "no-preference" = "reduce",
) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion,
  });
  await signInAs(context, user);
  return { context, page: await context.newPage() };
}

test.describe("the loader", () => {
  test("is a file the website serves, and it is a real animation", async ({ request }) => {
    const response = await request.get("/loader.json");
    expect(response.ok()).toBe(true);
    const animation = (await response.json()) as { layers: unknown[]; op: number };
    expect(animation.layers.length).toBeGreaterThan(0);
    expect(animation.op).toBeGreaterThan(0);
  });

  test("shows while My boards loads, with a name for a screen reader, and then goes away", async ({
    browser,
  }) => {
    const user = await createUser("Ada Lovelace");
    const { context, page } = await signedIn(browser, user);
    await slow(page, "**/rest/v1/boards**", 2500);
    await page.goto("/boards");

    const loader = page.getByTestId("loader");
    await expect(loader).toBeVisible();
    await expect(loader).toHaveAttribute("role", "status");
    await expect(loader).toContainText("Loading your boards");
    // the picture itself: the animation draws an svg
    await expect(loader.locator("svg path").first()).toBeAttached({ timeout: 10_000 });

    await expect(page.getByTestId("board-count")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("loader")).toHaveCount(0);
    await context.close();
  });

  test("shows while a saved board is opening", async ({ browser }) => {
    const user = await createUser("Grace Hopper");
    const { context, page } = await signedIn(browser, user);
    await page.goto("/boards");
    await page.getByTestId("new-board").click();
    await expect(page).toHaveURL(/\/boards\/[0-9a-f-]{36}/);
    const address = page.url();

    await slow(page, "**/rest/v1/boards**", 2500);
    await page.goto(address);
    await expect(page.getByTestId("loader").first()).toBeVisible();
    await expect(page.getByTestId("loader").first()).toContainText(/Opening the board|Loading/);
    await expect(page.getByTestId("board-canvas")).toBeVisible({ timeout: 20_000 });
    await context.close();
  });

  test("shows while the practice interviews load", async ({ browser }) => {
    const user = await createUser("Katherine Johnson");
    await seedInterview(user);
    const { context, page } = await signedIn(browser, user);
    await slow(page, "**/rest/v1/interviews**", 2500);
    await page.goto("/interviews");

    const loader = page.getByTestId("loader");
    await expect(loader).toBeVisible();
    await expect(loader).toContainText("Loading your interviews");
    await expect(page.getByTestId("saved-interview")).toHaveCount(1, { timeout: 15_000 });
    await expect(page.getByTestId("loader")).toHaveCount(0);
    await context.close();
  });

  test("keeps still for somebody who asked for less motion, and plays for everybody else", async ({
    browser,
  }) => {
    const user = await createUser("Margaret Hamilton");

    const calm = await signedIn(browser, user, "reduce");
    await slow(calm.page, "**/rest/v1/boards**", 2500);
    await calm.page.goto("/boards");
    await expect(calm.page.getByTestId("loader")).toHaveAttribute("data-animating", "false");
    await calm.context.close();

    const lively = await signedIn(browser, user, "no-preference");
    await slow(lively.page, "**/rest/v1/boards**", 2500);
    await lively.page.goto("/boards");
    await expect(lively.page.getByTestId("loader")).toHaveAttribute("data-animating", "true");
    await lively.context.close();
  });

  test("the words are gone from the screen: it is a picture, with the label only for screen readers", async ({
    browser,
  }) => {
    const user = await createUser("Dorothy Vaughan");
    const { context, page } = await signedIn(browser, user);
    await slow(page, "**/rest/v1/boards**", 2500);
    await page.goto("/boards");
    const loader = page.getByTestId("loader");
    await expect(loader).toContainText("Loading your boards");
    // the label is there for a screen reader but takes no room on the screen
    const label = loader.getByText("Loading your boards");
    const box = await label.boundingBox();
    expect(box === null || (box.width <= 2 && box.height <= 2)).toBe(true);
    // and the animation has a real size
    const picture = await loader.locator("svg").first().boundingBox();
    expect(picture?.width ?? 0).toBeGreaterThanOrEqual(32);
    await context.close();
  });
});

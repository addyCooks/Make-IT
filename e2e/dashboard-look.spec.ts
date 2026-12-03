import { expect, test, type Browser, type Locator } from "@playwright/test";
import { createUser, signInAs } from "./support/accounts";

// "My boards" wears the landing page's look (see docs/design.md): a floating pill bar with the logo, a dotted page,
// a big heading, pastel tags, white cards that lift, and a pill-shaped main button. Checked in a real browser.

/**
 * A signed-in person on the dashboard. The tests run with "reduce motion" on (so nothing is caught half-way through an
 * animation); a test that checks something that moves asks for "no-preference".
 */
async function openDashboard(
  browser: Browser,
  name: string,
  width = 1280,
  height = 800,
  reducedMotion: "reduce" | "no-preference" = "reduce",
) {
  const user = await createUser(name);
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion });
  await signInAs(context, user);
  const page = await context.newPage();
  await page.goto("/boards");
  return { page, context };
}

const radius = (locator: Locator) =>
  locator.evaluate((element) => Number.parseFloat(getComputedStyle(element).borderTopLeftRadius));
const fontSize = (locator: Locator) =>
  locator.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));

test.describe("the dashboard has the landing page's look", () => {
  test("a floating bar with the logo, a dotted page, a big heading and a pill button", async ({
    browser,
  }) => {
    const { page, context } = await openDashboard(browser, "Ada Lovelace");
    await expect(page.getByTestId("board-count")).toBeVisible(); // the page is ready

    await expect(page.getByTestId("dashboard-dots")).toBeAttached();

    const bar = page.getByRole("navigation", { name: "Main" });
    await expect(bar).toBeVisible();
    await expect(bar.getByRole("link", { name: "Make IT" })).toHaveAttribute("href", "/");
    expect(await radius(bar)).toBeGreaterThan(999); // a pill, like the landing page's bar
    await expect(bar.getByTestId("signed-in-as")).toHaveText("Ada Lovelace");
    await expect(bar.getByTestId("sign-out")).toBeVisible();

    const heading = page.getByRole("heading", { level: 1, name: "My boards" });
    await expect(heading).toBeVisible();
    expect(await fontSize(heading)).toBeGreaterThanOrEqual(36);
    await expect(page.getByTestId("dashboard-welcome")).toContainText("Welcome back, Ada");
    await expect(page.getByTestId("board-count")).toHaveText("No boards yet");

    expect(await radius(bar.getByTestId("new-board"))).toBeGreaterThan(999);
    await expect(page.getByTestId("my-interviews-link")).toBeVisible();
    await context.close();
  });

  test("an empty dashboard invites the first board", async ({ browser }) => {
    const { page, context } = await openDashboard(browser, "Grace Hopper");
    const empty = page.getByTestId("no-boards");
    await expect(empty).toBeVisible();
    await empty.getByTestId("new-board-empty").click();
    await expect(page).toHaveURL(/\/boards\/[0-9a-f-]{36}/);
    await context.close();
  });

  test("a board is a white card with a pastel role tag, and it lifts under the pointer", async ({
    browser,
  }) => {
    const { page, context } = await openDashboard(
      browser,
      "Katherine Johnson",
      1280,
      800,
      "no-preference",
    );
    await page.getByTestId("new-board").click();
    await expect(page).toHaveURL(/\/boards\/[0-9a-f-]{36}/);
    await page.goto("/boards");

    await expect(page.getByTestId("board-count")).toHaveText("1 board");
    const card = page.getByTestId("board-card");
    await expect(card).toHaveCount(1);
    await expect(card.getByTestId("board-role")).toHaveCSS(
      "background-color",
      "rgb(221, 208, 255)",
    );
    expect(await radius(card)).toBeGreaterThanOrEqual(24);

    await expect.poll(() => card.evaluate((el) => getComputedStyle(el).translate)).toBe("none");
    await card.hover();
    await expect
      .poll(() => card.evaluate((el) => getComputedStyle(el).translate), { timeout: 3000 })
      .not.toBe("none");
    await context.close();
  });

  test("on a phone nothing sticks out sideways, and the buttons are still there", async ({
    browser,
  }) => {
    const { page, context } = await openDashboard(browser, "Margaret Hamilton", 375, 812);
    await expect(page.getByTestId("board-count")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.getByTestId("new-board")).toBeVisible();
    await expect(page.getByTestId("sign-out")).toBeVisible();
    await expect(page.getByTestId("my-interviews-link")).toBeVisible();
    await context.close();
  });
});

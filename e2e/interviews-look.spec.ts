import { expect, test, type Browser, type Locator } from "@playwright/test";
import { createUser, signInAs } from "./support/accounts";
import { seedInterview } from "./support/interviews";

// "My practice interviews" wears the same look as the landing page and "My boards" (see docs/design.md): a floating
// pill bar with the logo, a dotted page, a big heading, a pastel count tag, and white rounded cards. The sign-in card
// that signed-out people see on both pages wears it too. Checked in a real browser.

async function openInterviews(browser: Browser, name: string, width = 1280, height = 800) {
  const user = await createUser(name);
  const context = await browser.newContext({
    viewport: { width, height },
    reducedMotion: "reduce",
  });
  await signInAs(context, user);
  const page = await context.newPage();
  return { user, context, page };
}

const radius = (locator: Locator) =>
  locator.evaluate((element) => Number.parseFloat(getComputedStyle(element).borderTopLeftRadius));
const fontSize = (locator: Locator) =>
  locator.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));

test.describe("the interviews page has the website's look", () => {
  test("a floating bar with the logo, a dotted page, a big heading and a count tag", async ({
    browser,
  }) => {
    const { page, context } = await openInterviews(browser, "Ada Lovelace");
    await page.goto("/interviews");
    await expect(page.getByTestId("interview-count")).toBeVisible(); // the page is ready

    await expect(page.getByTestId("interviews-dots")).toBeAttached();

    const bar = page.getByRole("navigation", { name: "Main" });
    await expect(bar).toBeVisible();
    await expect(bar.getByRole("link", { name: "Make IT" })).toHaveAttribute("href", "/");
    expect(await radius(bar)).toBeGreaterThan(999);
    await expect(bar.getByTestId("signed-in-as")).toHaveText("Ada Lovelace");
    await expect(bar.getByTestId("sign-out")).toBeVisible();
    await expect(bar.getByTestId("my-boards-link")).toHaveAttribute("href", "/boards");
    expect(await radius(bar.getByTestId("my-boards-link"))).toBeGreaterThan(999);

    const heading = page.getByRole("heading", { level: 1, name: "My practice interviews" });
    await expect(heading).toBeVisible();
    expect(await fontSize(heading)).toBeGreaterThanOrEqual(36);
    await expect(page.getByTestId("interview-count")).toHaveText("No interviews yet");
    await context.close();
  });

  test("with no interviews yet it invites the first one, and the button goes to the board", async ({
    browser,
  }) => {
    const { page, context } = await openInterviews(browser, "Grace Hopper");
    await page.goto("/interviews");
    const empty = page.getByTestId("saved-interviews-empty");
    await expect(empty).toBeVisible();
    expect(await radius(empty)).toBeGreaterThanOrEqual(24);
    const start = empty.getByTestId("start-interview-link");
    await expect(start).toHaveAttribute("href", "/board");
    expect(await radius(start)).toBeGreaterThan(999);
    await context.close();
  });

  test("a saved interview is a white card with a pastel score, and opening it shows a rounded detail card", async ({
    browser,
  }) => {
    const { page, context, user } = await openInterviews(browser, "Katherine Johnson");
    await seedInterview(user, { topic: "Design Uber", overall: 7 });
    await page.goto("/interviews");

    await expect(page.getByTestId("interview-count")).toHaveText("1 interview");
    const row = page.getByTestId("saved-interview");
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Design Uber");
    await expect(row).toContainText("30 min");
    expect(await radius(row)).toBeGreaterThanOrEqual(16);
    await expect(row.getByTestId("interview-score-tag")).toContainText("7");

    await expect(page.getByTestId("saved-interview-pick")).toBeVisible();
    await row.click();
    const detail = page.getByTestId("saved-interview-detail");
    await expect(detail).toBeVisible();
    expect(await radius(detail)).toBeGreaterThanOrEqual(24);
    await expect(row).toHaveAttribute("aria-current", "true");
    await expect(detail.getByTestId("saved-chat-line")).toHaveCount(2);
    expect(await radius(detail.getByTestId("saved-interview-delete"))).toBeGreaterThan(999);
    await context.close();
  });

  test("on a phone nothing sticks out sideways, with and without an interview open", async ({
    browser,
  }) => {
    const { page, context, user } = await openInterviews(browser, "Margaret Hamilton", 375, 812);
    await seedInterview(user);
    await page.goto("/interviews");
    await expect(page.getByTestId("interview-count")).toHaveText("1 interview");
    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await overflow()).toBeLessThanOrEqual(0);
    await expect(page.getByTestId("sign-out")).toBeVisible();
    await expect(page.getByTestId("my-boards-link")).toBeVisible();

    await page.getByTestId("saved-interview").click();
    await expect(page.getByTestId("saved-interview-detail")).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(0);
    await context.close();
  });
});

test.describe("the sign-in card has the website's look", () => {
  for (const place of ["/interviews", "/boards"]) {
    test(`${place} asks for a sign-in on a dotted page, with a rounded card and pill buttons`, async ({
      browser,
    }) => {
      const context = await browser.newContext({ reducedMotion: "reduce" });
      const page = await context.newPage();
      await page.goto(place);
      const panel = page.getByTestId("sign-in-panel");
      await expect(panel).toBeVisible();
      await expect(page.getByTestId("auth-dots")).toBeAttached();
      expect(await radius(panel)).toBeGreaterThanOrEqual(24);
      expect(await radius(page.getByTestId("sign-in-github"))).toBeGreaterThan(999);
      expect(await radius(page.getByTestId("sign-in-google"))).toBeGreaterThan(999);
      await expect(page.getByRole("link", { name: "Make IT" })).toHaveAttribute("href", "/");
      await context.close();
    });
  }
});

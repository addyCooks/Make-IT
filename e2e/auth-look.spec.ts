import { expect, test, type Locator } from "@playwright/test";
import { createUser, signInAs } from "./support/accounts";
import { reachConsent } from "./support/consent";

// The sign-in page and the connector's "Allow" page wear the website's look (see docs/design.md): the dotted page, the
// floating bar with the logo, a big heading with an indigo accent, a white rounded card and pill-shaped buttons. Also: the
// page only offers the sign-in providers that are really switched on in Supabase. Checked in a real browser.

const radius = (locator: Locator) =>
  locator.evaluate((element) => Number.parseFloat(getComputedStyle(element).borderTopLeftRadius));
const fontSize = (locator: Locator) =>
  locator.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize));

test.use({ reducedMotion: "reduce", viewport: { width: 1280, height: 800 } });

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
const settings = (external: Record<string, boolean>) =>
  JSON.stringify({ external, disable_signup: false });

test.describe("the sign-in page", () => {
  test("a bar with the logo, a big heading, what an account gives, and a white card with pill buttons", async ({
    page,
  }) => {
    await page.goto("/boards");
    const card = page.getByTestId("sign-in-panel");
    await expect(card).toBeVisible();
    await expect(page.getByTestId("auth-dots")).toBeAttached();

    const bar = page.getByRole("navigation", { name: "Main" });
    await expect(bar.getByRole("link", { name: "Make IT" })).toHaveAttribute("href", "/");
    expect(await radius(bar)).toBeGreaterThan(999);

    const heading = page.getByRole("heading", { level: 1, name: "Sign in to see your boards" });
    await expect(heading).toBeVisible();
    expect(await fontSize(heading)).toBeGreaterThanOrEqual(40);

    const perks = page.getByTestId("sign-in-perk");
    expect(await perks.count()).toBeGreaterThanOrEqual(3);
    await expect(page.getByTestId("sign-in-perks")).toBeVisible();

    expect(await radius(card)).toBeGreaterThanOrEqual(24);
    expect(await radius(page.getByTestId("sign-in-github"))).toBeGreaterThan(999);
    expect(await radius(page.getByTestId("sign-in-google"))).toBeGreaterThan(999);
    const keepDrawing = page.getByTestId("sign-in-without-account");
    await expect(keepDrawing).toHaveAttribute("href", "/board");
    expect(await radius(keepDrawing)).toBeGreaterThan(999);
  });

  test("every page that needs an account says what it is for", async ({ page }) => {
    await page.goto("/interviews");
    await expect(
      page.getByRole("heading", { level: 1, name: "Sign in to see your interviews" }),
    ).toBeVisible();
    await page.goto("/boards");
    await expect(
      page.getByRole("heading", { level: 1, name: "Sign in to see your boards" }),
    ).toBeVisible();
  });

  test("on a phone nothing sticks out sideways and both buttons are there", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const page = await context.newPage();
    await page.goto("/boards");
    await expect(page.getByTestId("sign-in-github")).toBeVisible();
    await expect(page.getByTestId("sign-in-google")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await context.close();
  });
});

test.describe("only the sign-in providers that are switched on are offered", () => {
  test("both buttons when Supabase says both are on", async ({ page }) => {
    await page.route("**/auth/v1/settings", (route) =>
      route.fulfill({
        status: 200,
        headers: CORS,
        contentType: "application/json",
        body: settings({ github: true, google: true }),
      }),
    );
    await page.goto("/boards");
    await expect(page.getByTestId("sign-in-github")).toBeVisible();
    await expect(page.getByTestId("sign-in-google")).toBeVisible();
  });

  test("Google is left out while Supabase has it switched off, so nobody lands on an error page", async ({
    page,
  }) => {
    await page.route("**/auth/v1/settings", (route) =>
      route.fulfill({
        status: 200,
        headers: CORS,
        contentType: "application/json",
        body: settings({ github: true, google: false }),
      }),
    );
    await page.goto("/boards");
    await expect(page.getByTestId("sign-in-github")).toBeVisible();
    await expect(page.getByTestId("sign-in-google")).toHaveCount(0);
  });

  test("when the settings can not be read, both buttons are still offered", async ({ page }) => {
    await page.route("**/auth/v1/settings", (route) => route.abort());
    await page.goto("/boards");
    await expect(page.getByTestId("sign-in-github")).toBeVisible();
    await expect(page.getByTestId("sign-in-google")).toBeVisible();
  });

  test("with nothing switched on, it says so instead of showing dead buttons", async ({ page }) => {
    await page.route("**/auth/v1/settings", (route) =>
      route.fulfill({
        status: 200,
        headers: CORS,
        contentType: "application/json",
        body: settings({ github: false, google: false }),
      }),
    );
    await page.goto("/boards");
    await expect(page.getByTestId("sign-in-none")).toBeVisible();
    await expect(page.getByTestId("sign-in-github")).toHaveCount(0);
    await expect(page.getByTestId("sign-in-without-account")).toBeVisible();
  });
});

test.describe("the connector's Allow page", () => {
  test("a bar with the logo, who is asking, two clear lists, and a white card with pill buttons", async ({
    page,
  }) => {
    await reachConsent(page, "Ada Lovelace");
    const card = page.getByTestId("consent");
    await expect(page.getByTestId("auth-dots")).toBeAttached();
    await expect(page.getByRole("link", { name: "Make IT" })).toHaveAttribute("href", "/");

    const heading = page.getByRole("heading", {
      level: 1,
      name: "Let Claude Code use your Make IT boards?",
    });
    await expect(heading).toBeVisible();
    expect(await fontSize(heading)).toBeGreaterThanOrEqual(30);
    await expect(page.getByTestId("consent-who")).toContainText("Claude Code");
    await expect(page.getByTestId("consent-account")).toContainText(
      /ada-lovelace-\d+@example\.test/,
    );

    await expect(page.getByTestId("consent-can")).toHaveCount(4);
    await expect(page.getByTestId("consent-cannot")).toHaveCount(3);
    await expect(page.getByTestId("consent-can").first()).toContainText(
      "see the list of your boards",
    );
    await expect(page.getByTestId("consent-cannot").first()).toContainText("delete boards");

    expect(await radius(card)).toBeGreaterThanOrEqual(24);
    expect(await radius(page.getByTestId("consent-allow"))).toBeGreaterThan(999);
    expect(await radius(page.getByTestId("consent-deny"))).toBeGreaterThan(999);
    await expect(page.getByTestId("consent-returns")).toContainText("127.0.0.1:39117");
    await expect(card).toContainText("Only allow apps you trust");
  });

  test("on a phone nothing sticks out sideways and both buttons are there", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const page = await context.newPage();
    await reachConsent(page, "Grace Hopper");
    await expect(page.getByTestId("consent-allow")).toBeVisible();
    await expect(page.getByTestId("consent-deny")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await context.close();
  });

  test("a request that did not work uses the same look", async ({ browser }) => {
    const context = await browser.newContext();
    await signInAs(context, await createUser("Ann Fake"));
    const page = await context.newPage();
    await page.goto("/oauth/consent?authorization_id=../../etc/passwd");
    const problem = page.getByTestId("consent-problem");
    await expect(problem).toBeVisible();
    await expect(page.getByTestId("auth-dots")).toBeAttached();
    expect(await radius(problem)).toBeGreaterThanOrEqual(24);
    await expect(problem.getByRole("link", { name: "Go to my boards" })).toHaveAttribute(
      "href",
      "/boards",
    );
    await context.close();
  });
});

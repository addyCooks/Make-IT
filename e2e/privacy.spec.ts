import { expect, test } from "@playwright/test";
import { PRIVACY, PRIVACY_PATH } from "../src/components/privacy/privacyContent";
import { stickingOut } from "./support/layout";

// The privacy page (/privacy): the address Google asks for before an app that signs people in may be published, and the
// place anybody can read what Make IT does with their information. It has to be reachable from the home page and the
// sign-in page, say what the words in src/components/privacy/privacyContent.ts say, and fit every screen.

test.describe("finding the privacy page", () => {
  test("the footer of the home page links to it, and the link opens it", async ({ page }) => {
    test.setTimeout(90_000); // the first visit to a page waits for the development server to build it
    await page.goto("/");
    await page.getByTestId("footer-privacy").click();
    await expect(page).toHaveURL(new RegExp(`${PRIVACY_PATH}$`), { timeout: 45_000 });
    await expect(page.getByTestId("privacy-title")).toBeVisible();
  });

  test("the sign-in page links to it, before anybody signs in", async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto("/boards");
    await page.getByTestId("sign-in-privacy").click();
    await expect(page).toHaveURL(new RegExp(`${PRIVACY_PATH}$`), { timeout: 45_000 });
  });

  test("anybody can read it without signing in, and search engines may list it", async ({
    page,
  }) => {
    const response = await page.goto(PRIVACY_PATH);
    expect(response?.status()).toBe(200);
    // (a page with no robots tag at all may be listed, so only a tag that says "noindex" is wrong)
    const robots = await page
      .locator('meta[name="robots"]')
      .evaluateAll((tags) => tags.map((tag) => tag.getAttribute("content")).join(","));
    expect(robots).not.toMatch(/noindex/i);
    await expect(page).toHaveTitle(/Privacy/);
  });
});

test.describe("what the page says", () => {
  test("shows the date, the short version and every section, in order", async ({ page }) => {
    await page.goto(PRIVACY_PATH);
    await expect(page.getByTestId("privacy-title")).toContainText("privacy");
    const updated = page.getByTestId("privacy-updated");
    await expect(updated).toContainText(PRIVACY.updated);
    await expect(updated).toHaveAttribute("datetime", PRIVACY.updatedIso);

    await expect(page.getByTestId("privacy-short").getByRole("listitem")).toHaveCount(
      PRIVACY.short.length,
    );
    const sections = page.getByTestId("privacy-section");
    await expect(sections).toHaveCount(PRIVACY.sections.length);
    await expect(sections.locator("h2")).toHaveText(PRIVACY.sections.map((s) => s.title));
    // every section can be linked to
    await expect(sections).toHaveCount(PRIVACY.sections.length);
    for (const section of PRIVACY.sections) {
      await expect(page.locator(`#${section.id}`)).toHaveCount(1);
    }
  });

  test("says what is sent to the AI and that nothing is sold", async ({ page }) => {
    await page.goto(PRIVACY_PATH);
    const interview = page.locator("#interview");
    await expect(interview).toContainText("Groq");
    await expect(interview).toContainText("not your name or email");
    await expect(page.locator("#services")).toContainText("never sells your information");
    await expect(page.locator("#account")).toContainText("Limited Use");
  });

  test("the list of sections jumps to each one", async ({ page }) => {
    await page.goto(PRIVACY_PATH);
    const list = page.getByTestId("privacy-toc");
    await expect(list.getByRole("link")).toHaveCount(PRIVACY.sections.length);
    await list.getByRole("link", { name: "The AI interviewer" }).click();
    await expect(page).toHaveURL(/#interview$/);
    await expect(page.locator("#interview h2")).toBeInViewport();
  });

  test("the contact link goes to the project's issues, and a link goes back to the board", async ({
    page,
  }) => {
    await page.goto(PRIVACY_PATH);
    await expect(page.getByTestId("privacy-contact")).toHaveAttribute("href", PRIVACY.contact.href);
    await expect(page.getByTestId("privacy-back")).toHaveAttribute("href", "/board");
  });
});

const SIZES = [
  { name: "a small phone", width: 320, height: 568 },
  { name: "a phone", width: 390, height: 844 },
  { name: "a tablet", width: 768, height: 1024 },
  { name: "a laptop", width: 1280, height: 720 },
  { name: "a big monitor", width: 1920, height: 1080 },
];

for (const size of SIZES) {
  test.describe(`on ${size.name} (${size.width} x ${size.height})`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test("nothing reaches past the sides of the screen", async ({ page }) => {
      await page.goto(PRIVACY_PATH);
      await page.waitForLoadState("networkidle");
      expect(await stickingOut(page, size.width)).toEqual([]);
    });
  });
}

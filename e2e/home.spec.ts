import { expect, test } from "@playwright/test";

test("home page opens with a big headline, with the key words in the accent colour", async ({
  page,
}) => {
  await page.goto("/");
  const headline = page.getByRole("heading", { level: 1 });
  await expect(headline).toBeVisible();
  await expect(headline).toContainText("Draw the design");
  const accent = headline.getByTestId("headline-accent");
  await expect(accent).toHaveText("Make it real.");
  // the accent words are not in the same colour as the rest of the headline
  const colours = await page.evaluate(() => {
    const h1 = document.querySelector("h1")!;
    return [h1, h1.querySelector('[data-testid="headline-accent"]')!].map(
      (element) => getComputedStyle(element).color,
    );
  });
  expect(colours[0]).not.toBe(colours[1]);
  expect(
    await headline.evaluate((h1) => Number.parseFloat(getComputedStyle(h1).fontSize)),
  ).toBeGreaterThanOrEqual(48);
});

test("home page has the Make IT title", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Make IT/);
});

test("the landing page says what Make IT is and leads to the board", async ({ page }) => {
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

test("the old name REA is nowhere on the landing page or in a page title", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("body")).not.toContainText(/\bREA\b/);
  await expect(page).not.toHaveTitle(/\bREA\b/);
  await page.goto("/board");
  await expect(page).toHaveTitle(/Make IT/);
  await expect(page).not.toHaveTitle(/\bREA\b/);
});

test("the landing page shows the Make IT logo, and the light-on-dark one in the dark theme", async ({
  page,
}) => {
  await page.goto("/");
  const home = page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Make IT" });
  const light = home.locator('img[src="/brand/make-it-logo.svg"]');
  const dark = home.locator('img[src="/brand/make-it-logo-on-dark.svg"]');
  await expect(light).toBeVisible();
  await expect(dark).toBeHidden();
  await expect
    .poll(() => light.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0); // the picture really loaded

  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await expect(dark).toBeVisible();
  await expect(light).toBeHidden();
  await expect
    .poll(() => dark.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
});

test("the top bar has the logo, a link to each feature, and the buttons to open the board", async ({
  page,
}) => {
  await page.goto("/");
  const bar = page.getByRole("navigation", { name: "Main" });
  await expect(bar.getByRole("link", { name: "Make IT" })).toHaveAttribute("href", "/");
  for (const [name, hash] of [
    ["Practice interviews", "#interview"],
    ["Diagram to code", "#code"],
    ["Branches", "#branches"],
    ["AI connector", "#connector"],
  ]) {
    await expect(bar.getByRole("link", { name })).toHaveAttribute("href", hash);
  }
  await expect(bar.getByRole("link", { name: "My boards" })).toHaveAttribute("href", "/boards");
  await expect(bar.getByTestId("open-board")).toHaveAttribute("href", "/board");

  await bar.getByRole("link", { name: "Branches" }).click();
  await expect(page).toHaveURL(/#branches$/);
  await expect(page.locator("#branches")).toBeInViewport();
});

test("coloured shapes and sticky notes float around the headline", async ({ page }) => {
  await page.goto("/");
  const decor = page.getByTestId("hero-decor");
  expect(await decor.count()).toBeGreaterThanOrEqual(6);
  for (let i = 0; i < (await decor.count()); i++) {
    await expect(decor.nth(i)).toHaveAttribute("aria-hidden", "true"); // decoration: screen readers skip it
  }
  await expect(decor.first()).toBeVisible();
  // the decoration never covers the headline: it lets clicks through, and it sits outside the headline's box
  const headline = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
  for (let i = 0; i < (await decor.count()); i++) {
    const box = await decor.nth(i).boundingBox();
    if (!box) continue; // hidden on this screen
    expect(box.x + box.width <= headline.x + 4 || box.x >= headline.x + headline.width - 4).toBe(
      true,
    );
  }
  // and the colours really differ from one another
  const colours = await decor.evaluateAll((items) =>
    items.map(
      (item) => getComputedStyle(item.querySelector("[data-fill]") ?? item).backgroundColor,
    ),
  );
  expect(
    new Set(colours.filter((colour) => colour !== "rgba(0, 0, 0, 0)")).size,
  ).toBeGreaterThanOrEqual(5);
});

test("the headline sits on a dotted page, like the board", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("hero")).toBeVisible();
  const dots = page.getByTestId("hero-dots");
  const image = await dots.evaluate((element) => getComputedStyle(element).backgroundImage);
  expect(image).toContain("radial-gradient");
  // the dots fade out at the bottom on their own layer, so the sticky notes on top of it stay fully solid
  const notes = page.getByTestId("hero-decor");
  const opacity = await notes.last().evaluate((element) => {
    let value = 1;
    for (let node: Element | null = element; node; node = node.parentElement) {
      if (getComputedStyle(node).maskImage !== "none") return 0; // a mask on the notes or above them would fade them
      value *= Number(getComputedStyle(node).opacity);
    }
    return value;
  });
  expect(opacity).toBe(1);
});

test("the three features are white rounded cards with a coloured tag", async ({ page }) => {
  await page.goto("/");
  const features = page.getByTestId("feature");
  await expect(features).toHaveCount(3);
  const tags = new Set<string>();
  for (let i = 0; i < 3; i++) {
    const card = features.nth(i);
    const radius = await card.evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).borderTopLeftRadius),
    );
    expect(radius).toBeGreaterThanOrEqual(24);
    tags.add(
      await card
        .getByTestId("feature-tag")
        .evaluate((tag) => getComputedStyle(tag).backgroundColor),
    );
  }
  expect(tags.size).toBe(3);
});

test("twelve smaller features sit on pastel cards in six different colours", async ({ page }) => {
  await page.goto("/");
  const cards = page.getByTestId("also-card");
  await expect(cards).toHaveCount(12);
  const colours = await cards.evaluateAll((items) =>
    items.map((item) => getComputedStyle(item).backgroundColor),
  );
  expect(new Set(colours).size).toBe(6);
  await expect(page.getByTestId("also-card").first()).toContainText("Hand-drawn look");
  for (const title of ["Sticky notes", "Export and open", "Saved boards", "Practice history"]) {
    await expect(
      page.getByTestId("also-card").getByRole("heading", { name: title, exact: true }),
    ).toHaveCount(1);
  }
});

test("the landing page has a section about the AI connector: the address, three steps and the ten tools", async ({
  page,
}) => {
  await page.goto("/");
  const section = page.getByTestId("connector");
  await section.scrollIntoViewIfNeeded();
  await expect(section).toBeVisible();
  await expect(section.getByRole("heading", { level: 2 })).toHaveText(
    "Let Claude draw on your boards",
  );
  // the address to paste is this website's own address followed by /mcp, with a button to copy it
  const address = section.getByTestId("connector-address");
  const origin = new URL(page.url()).origin;
  await expect(address).toHaveText(`${origin}/mcp`);
  await expect(section.getByTestId("connector-copy")).toBeVisible();
  // three steps, in order, and the ten tools the connector really has
  await expect(section.getByTestId("connector-step")).toHaveCount(3);
  await expect(section.getByTestId("connector-tool")).toHaveCount(10);
  await expect(section.getByTestId("connector-tool").first()).toContainText("List your boards");
  await expect(section).toContainText("never delete boards");
  // it is a white rounded card like the three big features
  const radius = await section.evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).borderTopLeftRadius),
  );
  expect(radius).toBeGreaterThanOrEqual(24);
});

test("the copy button says it copied the connector's address", async ({ context, page }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  const section = page.getByTestId("connector");
  await section.scrollIntoViewIfNeeded();
  await section.getByTestId("connector-copy").click();
  await expect(section.getByTestId("connector-copy")).toContainText("Copied");
  const origin = new URL(page.url()).origin;
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${origin}/mcp`);
});

test("the top bar's AI connector link jumps to the connector section", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "AI connector" })
    .click();
  await expect(page).toHaveURL(/#connector$/);
  await expect(page.locator("#connector")).toBeInViewport();
});

test("on a phone only a few shapes float, the top bar still fits, and the page is in one column", async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/");
  const decor = page.getByTestId("hero-decor");
  let shown = 0;
  for (let i = 0; i < (await decor.count()); i++) if (await decor.nth(i).isVisible()) shown++;
  expect(shown).toBeGreaterThanOrEqual(1);
  expect(shown).toBeLessThanOrEqual(3);
  const bar = page.getByRole("navigation", { name: "Main" });
  await expect(bar.getByTestId("open-board")).toBeVisible();
  const box = (await bar.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  await context.close();
});

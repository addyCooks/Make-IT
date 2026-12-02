import { expect, test, type Locator, type Page } from "@playwright/test";

// Motion (Phase 17): things ease and pop instead of jumping, and none of it moves for someone who asked their
// device for less motion. The other end-to-end files run with reduced motion (see playwright.config.ts) so that
// nothing is ever caught half-way; this file switches it on or off for itself.

/** One CSS value of an element, as the browser works it out right now. */
const style = (locator: Locator, property: string) =>
  locator.evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), property);

async function openBoard(page: Page) {
  await page.goto("/board?devtools=off");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]");
  return canvas;
}

/** Remembers every value `data-animating` takes on the canvas, so a short animation cannot be missed. */
async function recordAnimating(page: Page) {
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLElement>('[data-testid="board-canvas"]')!;
    const seen: string[] = [];
    (window as unknown as { __animating: string[] }).__animating = seen;
    new MutationObserver(() => seen.push(canvas.dataset.animating ?? "")).observe(canvas, {
      attributes: true,
      attributeFilter: ["data-animating"],
    });
  });
}
/** How many separate times the board was animating: "false, true, true, false, true" is two. */
const animationRuns = (values: string[]) =>
  values.filter((value, i) => value === "true" && values[i - 1] !== "true").length;
const animatingSeen = (page: Page) =>
  page.evaluate(() => (window as unknown as { __animating: string[] }).__animating);

async function drawBox(page: Page) {
  await page.getByTestId("tool-rectangle").click();
  await page.mouse.move(300, 300);
  await page.mouse.down();
  await page.mouse.move(460, 400, { steps: 6 });
  await page.mouse.up();
}

test.describe("with motion", () => {
  test.use({ reducedMotion: "no-preference" });

  test("a menu pops open and a dialog fades in over the board", async ({ page }) => {
    await openBoard(page);
    await page.getByTestId("menu-button").click();
    await expect(page.getByTestId("menu")).toBeVisible();
    expect(await style(page.getByTestId("menu"), "animation-name")).toBe("motion-pop");

    await page.getByTestId("menu-shortcuts").click();
    const dialog = page.getByTestId("shortcuts-dialog");
    await expect(dialog).toBeVisible();
    expect(await style(dialog, "animation-name")).toBe("motion-pop");
    expect(await style(dialog.locator(".."), "animation-name")).toBe("motion-fade");
  });

  test("buttons ease between colours and sink a little when pressed", async ({ page }) => {
    await openBoard(page);
    const button = page.getByTestId("tool-diamond");
    expect(await style(button, "transition-duration")).toContain("0.15s");
    expect(await style(button, "transition-property")).toContain("background-color");
    await button.hover();
    await page.mouse.down();
    await expect.poll(() => style(button, "scale")).toBe("0.96");
    await page.mouse.up();
  });

  test("a side panel slides in", async ({ page }) => {
    await openBoard(page);
    await page.getByTestId("code-button").click();
    await expect(page.getByTestId("code-panel")).toBeVisible();
    expect(await style(page.getByTestId("code-panel"), "animation-name")).toBe("motion-slide-in");
  });

  test("switching theme fades the colours for a moment and then lets go", async ({ page }) => {
    await openBoard(page);
    const html = page.locator("html");
    await page.getByTestId("theme-toggle").click();
    await expect(html).toHaveClass(/theme-fading/);
    await expect(html).toHaveClass(/dark/);
    await expect(html).not.toHaveClass(/theme-fading/, { timeout: 3000 });
    expect(await style(page.getByTestId("board-canvas"), "animation-name")).toBe("none");
  });

  test("a new box settles and a copy of a note pops; a note you just typed does not pop twice", async ({
    page,
  }) => {
    const canvas = await openBoard(page);
    await recordAnimating(page);
    const runs = async () => animationRuns(await animatingSeen(page));

    await drawBox(page);
    await expect.poll(runs).toBe(1);
    await expect(canvas).toHaveAttribute("data-animating", "false");

    // typing a note: its paper pops in the editor, and the finished note simply stays where it was
    await page.getByTestId("tool-note").click();
    await page.mouse.click(700, 500);
    expect(await style(page.getByTestId("note-editor-paper"), "animation-name")).toBe("motion-pop");
    await page.keyboard.type("hello");
    await page.keyboard.press("Escape");
    await expect(canvas).toHaveAttribute("data-element-count", "2");
    await page.waitForTimeout(400);
    expect(await runs()).toBe(1);

    // a copy of it pops onto the board, and then the board stops drawing again
    await page.keyboard.press("Control+d");
    await expect(canvas).toHaveAttribute("data-element-count", "3");
    await expect.poll(runs).toBe(2);
    await expect(canvas).toHaveAttribute("data-animating", "false");
  });

  test("the landing page rises into place and its shapes float, each at its own pace", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.goto("/");
    expect(await style(page.locator("h1"), "animation-name")).toBe("motion-rise");
    const decor = page.getByTestId("hero-decor").filter({ visible: true });
    expect(await decor.count()).toBeGreaterThan(3);
    const names = new Set<string>();
    const times = new Set<string>();
    for (let i = 0; i < (await decor.count()); i++) {
      names.add(await style(decor.nth(i), "animation-name"));
      times.add(await style(decor.nth(i), "animation-duration"));
    }
    expect([...names]).toEqual(["motion-float"]);
    expect(times.size).toBeGreaterThan(1);
  });
});

test.describe("with less motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("nothing on the board fades, pops or eases", async ({ page }) => {
    const canvas = await openBoard(page);
    await page.getByTestId("menu-button").click();
    expect(await style(page.getByTestId("menu"), "animation-name")).toBe("none");
    await page.keyboard.press("Escape");
    expect(await style(page.getByTestId("tool-diamond"), "transition-duration")).toBe("0s");
    expect(await style(page.getByRole("toolbar"), "animation-name")).toBe("none");

    await recordAnimating(page);
    await drawBox(page);
    await expect.poll(async () => (await canvas.getAttribute("data-elements")) !== "[]").toBe(true);
    await page.waitForTimeout(400);
    expect(await animatingSeen(page)).not.toContain("true");

    await page.getByTestId("theme-toggle").click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator("html")).not.toHaveClass(/theme-fading/);
  });

  test("the landing page is still, and everything on it is there", async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.goto("/");
    expect(await style(page.locator("h1"), "animation-name")).toBe("none");
    expect(await style(page.getByTestId("hero-decor").first(), "animation-name")).toBe("none");
    expect(await style(page.getByTestId("feature").first(), "animation-name")).toBe("none");
    await expect(page.locator("h1")).toBeVisible();
    expect(await style(page.locator("h1"), "opacity")).toBe("1");
  });
});

import { expect, test, type Locator, type Page } from "@playwright/test";

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 8 });
  await page.mouse.up();
}

/** The brightest (0 to 255) of the visible pixels in a small area of the canvas. */
async function inkBrightness(canvas: Locator, x: number, y: number): Promise<number> {
  return canvas.evaluate(
    (element, point) => {
      const c = element as HTMLCanvasElement;
      const scale = c.width / c.getBoundingClientRect().width;
      const data = c
        .getContext("2d")!
        .getImageData(
          Math.round((point.x - 6) * scale),
          Math.round((point.y - 20) * scale),
          Math.round(12 * scale),
          Math.round(40 * scale),
        ).data;
      let brightest = -1;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 200) continue; // see-through pixels are not ink
        const light = (data[i] + data[i + 1] + data[i + 2]) / 3;
        // the dotted grid is grey and faint; ink is much darker or lighter than it
        if (Math.abs(light - 128) > 40) brightest = Math.max(brightest, light);
      }
      return brightest;
    },
    { x, y },
  );
}

const pageBackground = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test("switches between the light and the dark theme, and remembers the choice", async ({
  page,
}) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  const toggle = page.getByTestId("theme-toggle");
  await expect(canvas).toHaveAttribute("data-elements", "[]");

  await test.step("starts light (that is what this browser prefers)", async () => {
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
    await expect(canvas).toHaveAttribute("data-theme", "light");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(await pageBackground(page)).toBe("rgb(246, 245, 241)"); // the warm paper of the new look
  });

  await page.keyboard.press("2");
  await drag(page, [300, 200], [500, 300]); // a rectangle with the default dark ink
  await expect
    .poll(async () => (await canvas.getAttribute("data-elements"))?.length)
    .toBeGreaterThan(5);
  // new shapes start with a bright pastel fill: take it off, so what is measured below is only the ink
  await page.getByTestId("background-swatch-transparent").click();
  await expect
    .poll(
      async () =>
        JSON.parse((await canvas.getAttribute("data-elements"))!)[0].style.backgroundColor,
    )
    .toBe("transparent");

  await test.step("the ink is dark on the light page", async () => {
    await page.mouse.click(700, 500); // deselect
    expect(await inkBrightness(canvas, 300, 250)).toBeLessThan(90);
  });

  await test.step("dark mode flips the page and the canvas colours, but not the drawing itself", async () => {
    await toggle.click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect(canvas).toHaveAttribute("data-theme", "dark");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(await pageBackground(page)).toBe("rgb(18, 18, 18)");
    await expect.poll(async () => inkBrightness(canvas, 300, 250)).toBeGreaterThan(180); // light ink now
    // the stored colour is still the dark one: only the way it is drawn changed
    const element = JSON.parse((await canvas.getAttribute("data-elements"))!)[0];
    expect(element.style.strokeColor).toBe("#1e1e1e");
  });

  await test.step("the choice survives a reload, with no flash of the light page", async () => {
    // let the drawing finish saving first, or the reload could come before it is written
    await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect(canvas).toHaveAttribute("data-theme", "dark");
    await expect.poll(async () => inkBrightness(canvas, 300, 250)).toBeGreaterThan(180);
  });

  await test.step("and back to light again", async () => {
    await toggle.click();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
    await expect.poll(async () => inkBrightness(canvas, 300, 250)).toBeLessThan(90);
  });
});

test.describe("when the system is set to dark", () => {
  test.use({ colorScheme: "dark" });

  test("starts dark, until the person chooses otherwise", async ({ page }) => {
    await page.goto("/board");
    const canvas = page.getByTestId("board-canvas");
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect(canvas).toHaveAttribute("data-theme", "dark");

    await page.getByTestId("theme-toggle").click(); // choose light
    await expect(canvas).toHaveAttribute("data-theme", "light");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/); // the choice beats the system
    await expect(canvas).toHaveAttribute("data-theme", "light");
  });
});

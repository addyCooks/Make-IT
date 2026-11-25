import { expect, test, type Locator, type Page } from "@playwright/test";

interface Summary {
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The canvas publishes a short summary of the scene's elements in a data attribute. */
async function readElements(canvas: Locator): Promise<Summary[]> {
  const raw = await canvas.getAttribute("data-elements");
  return JSON.parse(raw ?? "[]") as Summary[];
}

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 8 });
  await page.mouse.up();
}

test("draws every shape with the toolbar and the keyboard shortcuts", async ({ page }) => {
  await page.goto("/board");

  const canvas = page.getByTestId("board-canvas");
  const tool = (name: string) => page.getByTestId(`tool-${name}`);
  const count = async () => (await readElements(canvas)).length;
  const last = async () => (await readElements(canvas)).at(-1);

  await expect(canvas).toBeVisible();
  await expect(tool("select")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => readElements(canvas)).toEqual([]);

  await test.step("rectangle, picked on the toolbar", async () => {
    await tool("rectangle").click();
    await expect(tool("rectangle")).toHaveAttribute("aria-pressed", "true");
    await drag(page, [150, 150], [350, 250]);
    await expect
      .poll(last)
      .toMatchObject({ type: "rectangle", x: 150, y: 150, width: 200, height: 100 });
    // after one shape the tool jumps back to Selection
    await expect(tool("select")).toHaveAttribute("aria-pressed", "true");
  });

  await test.step("diamond, ellipse, arrow and line, picked with the number keys", async () => {
    await page.keyboard.press("3");
    await expect(tool("diamond")).toHaveAttribute("aria-pressed", "true");
    await drag(page, [400, 150], [500, 250]);
    await expect
      .poll(last)
      .toMatchObject({ type: "diamond", x: 400, y: 150, width: 100, height: 100 });

    await page.keyboard.press("4");
    await drag(page, [550, 150], [700, 230]);
    await expect
      .poll(last)
      .toMatchObject({ type: "ellipse", x: 550, y: 150, width: 150, height: 80 });

    await page.keyboard.press("5");
    await drag(page, [150, 350], [350, 400]);
    await expect
      .poll(last)
      .toMatchObject({ type: "arrow", x: 150, y: 350, width: 200, height: 50 });

    // dragging up and to the right still gives a box with positive size
    await page.keyboard.press("6");
    await drag(page, [400, 350], [700, 320]);
    await expect.poll(last).toMatchObject({ type: "line", x: 400, y: 320, width: 300, height: 30 });

    expect(await count()).toBe(5);
  });

  await test.step("Shift keeps a rectangle square", async () => {
    await page.keyboard.press("2");
    await page.keyboard.down("Shift");
    await drag(page, [150, 450], [250, 480]);
    await page.keyboard.up("Shift");
    await expect
      .poll(last)
      .toMatchObject({ type: "rectangle", x: 150, y: 450, width: 100, height: 100 });
  });

  await test.step("Shift snaps a line to a 15 degree angle", async () => {
    await page.keyboard.press("6");
    await page.keyboard.down("Shift");
    // 300 right and 20 down is about 4 degrees, which snaps to 0 degrees: a flat line
    await drag(page, [400, 500], [700, 520]);
    await page.keyboard.up("Shift");
    await expect.poll(async () => (await last())?.type).toBe("line");
    const line = await last();
    expect(line?.height).toBeCloseTo(0, 6);
    expect(line?.width).toBeCloseTo(Math.hypot(300, 20), 6);
    expect(await count()).toBe(7);
  });

  await test.step("a click without a drag draws nothing and keeps the tool", async () => {
    await page.keyboard.press("2");
    await page.mouse.click(600, 600);
    expect(await count()).toBe(7);
    await expect(tool("rectangle")).toHaveAttribute("aria-pressed", "true");
  });

  await test.step("Escape cancels a shape that is being drawn", async () => {
    await page.mouse.move(700, 600);
    await page.mouse.down();
    await page.mouse.move(800, 650, { steps: 5 });
    await page.keyboard.press("Escape");
    await page.mouse.up();
    expect(await count()).toBe(7);
    await page.keyboard.press("1");
    await expect(tool("select")).toHaveAttribute("aria-pressed", "true");
  });

  await test.step("the hand tool pans the canvas", async () => {
    await page.keyboard.press("h");
    await expect(tool("hand")).toHaveAttribute("aria-pressed", "true");
    await drag(page, [300, 300], [350, 320]);
    await expect
      .poll(async () => JSON.parse((await canvas.getAttribute("data-viewport")) ?? "{}"))
      .toMatchObject({ x: -50, y: -20 });
    expect(await count()).toBe(7); // panning draws nothing
  });
});

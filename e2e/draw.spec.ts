import { expect, test, type Locator, type Page } from "@playwright/test";

interface Summary {
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** How many points a line, arrow or pen stroke has. */
  points?: number;
  /** The words in a text element. */
  text?: string;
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
  // The page sets this attribute once it has started up, so key presses and clicks before it would be lost.
  await expect(canvas).toHaveAttribute("data-elements", "[]");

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

test("draws freehand with the pen", async ({ page }) => {
  await page.goto("/board");

  const canvas = page.getByTestId("board-canvas");
  const penTool = page.getByTestId("tool-pen");
  const strokes = async () => (await readElements(canvas)).filter((el) => el.type === "pen");

  await expect(canvas).toBeVisible();
  // The page sets this attribute once it has started up, so key presses and clicks before it would be lost.
  await expect(canvas).toHaveAttribute("data-elements", "[]");

  /** Draws a wave: 30 steps to the right, going up and down. */
  const wave = async (startX: number, startY: number) => {
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    for (let i = 1; i <= 30; i++) {
      await page.mouse.move(startX + i * 10, startY + Math.sin(i / 2) * 30);
    }
    await page.mouse.up();
  };

  await test.step("a stroke is one element that remembers all its points", async () => {
    await page.keyboard.press("7");
    await expect(penTool).toHaveAttribute("aria-pressed", "true");
    await wave(100, 200);
    await expect.poll(async () => (await strokes()).length).toBe(1);
    const [stroke] = await strokes();
    expect(stroke.points).toBeGreaterThanOrEqual(20);
    // 30 steps of 10 pixels: the box is about 300 wide, and the wave is up to 60 tall
    expect(stroke.x).toBeCloseTo(100, 0);
    expect(stroke.width).toBeCloseTo(300, 0);
    expect(stroke.height).toBeGreaterThan(30);
    expect(stroke.height).toBeLessThan(62);
  });

  await test.step("the pen stays picked, so strokes can follow each other", async () => {
    await expect(penTool).toHaveAttribute("aria-pressed", "true");
    await wave(100, 400);
    await expect.poll(async () => (await strokes()).length).toBe(2);
  });

  await test.step("a click makes a dot", async () => {
    await page.mouse.click(600, 500);
    await expect.poll(async () => (await strokes()).length).toBe(3);
    const dot = (await strokes())[2];
    expect(dot.points).toBe(1);
    expect(dot.width).toBe(0);
    expect(dot.height).toBe(0);
  });

  await test.step("Escape throws away a stroke that is still being drawn", async () => {
    await page.mouse.move(100, 550);
    await page.mouse.down();
    await page.mouse.move(200, 560, { steps: 5 });
    await page.keyboard.press("Escape");
    await page.mouse.up();
    expect((await strokes()).length).toBe(3);
  });

  await test.step("lines and arrows keep two points", async () => {
    await page.keyboard.press("6");
    await page.mouse.move(400, 100);
    await page.mouse.down();
    await page.mouse.move(500, 150, { steps: 5 });
    await page.mouse.up();
    await expect
      .poll(async () => (await readElements(canvas)).find((el) => el.type === "line")?.points)
      .toBe(2);
  });
});

test("adds and edits multi-line text", async ({ page }) => {
  await page.goto("/board");

  const canvas = page.getByTestId("board-canvas");
  const editor = page.getByTestId("text-editor");
  const tool = (name: string) => page.getByTestId(`tool-${name}`);
  const texts = async () => (await readElements(canvas)).filter((el) => el.type === "text");

  await expect(canvas).toHaveAttribute("data-elements", "[]");

  await test.step("the text tool opens an editor where you click, and Enter starts a new line", async () => {
    await page.keyboard.press("8");
    await page.mouse.click(200, 200);
    await expect(editor).toBeVisible();
    await expect(editor).toBeFocused();

    await page.keyboard.type("Hello big");
    await page.keyboard.press("Enter");
    await page.keyboard.type("World");
    // the text must not slide up inside the editor, or it would jump when the editor closes
    expect(await editor.evaluate((el) => el.scrollTop)).toBe(0);
    // the letters typed above (l, o, d...) are tool shortcuts, but not while typing in the editor
    await expect(tool("text")).toHaveAttribute("aria-pressed", "true");
    expect(await texts()).toHaveLength(0); // still being typed, so not in the scene yet

    await page.keyboard.press("Escape");
    await expect(editor).toBeHidden();
    await expect.poll(async () => (await texts()).length).toBe(1);
    expect((await texts())[0]).toMatchObject({
      type: "text",
      x: 200,
      y: 200,
      text: "Hello big\nWorld",
    });
    expect((await texts())[0].width).toBeGreaterThan(30);
    expect((await texts())[0].height).toBeCloseTo(50, 0); // two lines of 25
    await expect(tool("select")).toHaveAttribute("aria-pressed", "true");
  });

  await test.step("empty text is not kept", async () => {
    await page.keyboard.press("8");
    await page.mouse.click(600, 200);
    await expect(editor).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(editor).toBeHidden();
    expect(await texts()).toHaveLength(1);
  });

  await test.step("double-clicking a text opens it for editing, and Ctrl+Enter saves it", async () => {
    await page.mouse.dblclick(210, 215);
    await expect(editor).toBeVisible();
    await expect(editor).toHaveValue("Hello big\nWorld");
    await page.keyboard.type("!");
    await page.keyboard.press("Control+Enter");
    await expect(editor).toBeHidden();
    await expect.poll(async () => (await texts())[0]?.text).toBe("Hello big\nWorld!");
    expect(await texts()).toHaveLength(1); // edited, not duplicated
  });

  await test.step("double-clicking empty canvas starts a new text", async () => {
    await page.mouse.dblclick(500, 400);
    await expect(editor).toBeVisible();
    await expect(editor).toHaveValue("");
    await page.keyboard.type("free");
    await page.keyboard.press("Escape");
    await expect.poll(async () => (await texts()).length).toBe(2);
    expect((await texts())[1]).toMatchObject({ x: 500, y: 400, text: "free" });
  });

  await test.step("clicking somewhere else also saves the text", async () => {
    await page.keyboard.press("8");
    await page.mouse.click(300, 500);
    await expect(editor).toBeVisible();
    await page.keyboard.type("blur");
    await page.mouse.click(800, 300);
    await expect(editor).toBeHidden();
    await expect.poll(async () => (await texts()).length).toBe(3);
    expect((await texts())[2].text).toBe("blur");
  });

  await test.step("erasing all of a text deletes it", async () => {
    await page.mouse.dblclick(310, 510);
    await expect(editor).toHaveValue("blur");
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Escape");
    await expect(editor).toBeHidden();
    await expect.poll(async () => (await texts()).length).toBe(2);
  });
});

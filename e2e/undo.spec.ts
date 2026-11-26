import { expect, test, type Locator, type Page } from "@playwright/test";

interface Summary {
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  selected: boolean;
  text?: string;
}

async function readElements(canvas: Locator): Promise<Summary[]> {
  return JSON.parse((await canvas.getAttribute("data-elements")) ?? "[]") as Summary[];
}

async function drag(
  page: Page,
  from: { x: number; y: number } | [number, number],
  to: { x: number; y: number } | [number, number],
) {
  const [fx, fy] = Array.isArray(from) ? from : [from.x, from.y];
  const [tx, ty] = Array.isArray(to) ? to : [to.x, to.y];
  await page.mouse.move(fx, fy);
  await page.mouse.down();
  await page.mouse.move(tx, ty, { steps: 10 });
  await page.mouse.up();
}

test("undoes and redoes drawing, moving, resizing, deleting and typing", async ({ page }) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  const all = () => readElements(canvas);
  const first = async () => (await all())[0];
  const handle = async (name: string) =>
    JSON.parse((await canvas.getAttribute("data-handles")) ?? "{}")[name] as {
      x: number;
      y: number;
    };

  await expect(canvas).toHaveAttribute("data-elements", "[]");

  await test.step("Ctrl+Z undoes a drawing, Ctrl+Shift+Z and Ctrl+Y redo it", async () => {
    await page.keyboard.press("2");
    await drag(page, [150, 150], [350, 250]);
    await expect.poll(async () => (await all()).length).toBe(1);

    await page.keyboard.press("Control+z");
    await expect.poll(async () => (await all()).length).toBe(0);
    await page.keyboard.press("Control+Shift+z");
    await expect.poll(first).toMatchObject({ x: 150, y: 150, width: 200, height: 100 });

    await page.keyboard.press("Control+z");
    await expect.poll(async () => (await all()).length).toBe(0);
    await page.keyboard.press("Control+y");
    await expect.poll(first).toMatchObject({ x: 150, y: 150 });
  });

  await test.step("a whole drag is one step", async () => {
    await page.mouse.click(150, 200); // select the rectangle by its left edge
    await drag(page, [150, 200], [250, 250]); // ten mouse moves, one drag
    await expect.poll(first).toMatchObject({ x: 250, y: 200 });

    await page.keyboard.press("Control+z");
    await expect.poll(first).toMatchObject({ x: 150, y: 150 }); // straight back, not part way
    await page.keyboard.press("Control+Shift+z");
    await expect.poll(first).toMatchObject({ x: 250, y: 200 });
  });

  await test.step("a resize is one step", async () => {
    const se = await handle("se");
    await drag(page, se, { x: se.x + 60, y: se.y + 30 });
    await expect.poll(first).toMatchObject({ width: 260, height: 130 });
    await page.keyboard.press("Control+z");
    await expect.poll(first).toMatchObject({ width: 200, height: 100 });
  });

  await test.step("holding an arrow key is one step", async () => {
    for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
    await expect.poll(first).toMatchObject({ x: 255 });
    await page.keyboard.press("Control+z");
    await expect.poll(first).toMatchObject({ x: 250 });
  });

  await test.step("undoing a delete brings the shape back, selected", async () => {
    await page.keyboard.press("Delete");
    await expect.poll(async () => (await all()).length).toBe(0);
    await page.keyboard.press("Control+z");
    await expect.poll(first).toMatchObject({ x: 250, selected: true });
  });

  await test.step("typing a text is one step", async () => {
    await page.keyboard.press("8");
    await page.mouse.click(500, 400);
    await page.keyboard.type("hello");
    await page.keyboard.press("Escape");
    await expect.poll(async () => (await all()).length).toBe(2);
    expect((await all())[1]).toMatchObject({ type: "text", text: "hello" });

    await page.keyboard.press("Control+z");
    await expect.poll(async () => (await all()).length).toBe(1);
    await page.keyboard.press("Control+Shift+z");
    await expect.poll(async () => (await all())[1]).toMatchObject({ text: "hello" });
  });

  await test.step("a new change after an undo makes the undone steps impossible to redo", async () => {
    await page.keyboard.press("Control+z"); // the text goes
    await expect.poll(async () => (await all()).length).toBe(1);
    await page.keyboard.press("3");
    await drag(page, [600, 150], [700, 250]); // draw a diamond instead
    await expect.poll(async () => (await all()).length).toBe(2);
    await page.keyboard.press("Control+Shift+z"); // nothing to redo now
    await page.waitForTimeout(150);
    expect(await all()).toHaveLength(2);
    expect((await all())[1].type).toBe("diamond");
  });

  await test.step("everything can be undone back to the empty board", async () => {
    for (let i = 0; i < 10; i++) await page.keyboard.press("Control+z");
    await expect.poll(async () => (await all()).length).toBe(0);
  });
});

test("the undo and redo buttons work and show when there is nothing to do", async ({ page }) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  const undo = page.getByTestId("undo-button");
  const redo = page.getByTestId("redo-button");

  await expect(canvas).toHaveAttribute("data-elements", "[]");
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();

  await page.keyboard.press("2");
  await page.mouse.move(150, 150);
  await page.mouse.down();
  await page.mouse.move(300, 250, { steps: 8 });
  await page.mouse.up();
  await expect(undo).toBeEnabled();
  await expect(redo).toBeDisabled();

  await undo.click();
  await expect.poll(async () => (await readElements(canvas)).length).toBe(0);
  await expect(undo).toBeDisabled();
  await expect(redo).toBeEnabled();

  await redo.click();
  await expect.poll(async () => (await readElements(canvas)).length).toBe(1);
  await expect(redo).toBeDisabled();
});

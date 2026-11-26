import { expect, test, type Locator, type Page } from "@playwright/test";

interface Summary {
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
}

async function readElements(canvas: Locator): Promise<Summary[]> {
  return JSON.parse((await canvas.getAttribute("data-elements")) ?? "[]") as Summary[];
}

/** Where the handles of the selection are on screen (the canvas publishes them for tests). */
async function readHandles(canvas: Locator): Promise<Record<string, { x: number; y: number }>> {
  return JSON.parse((await canvas.getAttribute("data-handles")) ?? "{}");
}

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

test("resizes and rotates a shape with its handles", async ({ page }) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  const shape = async () => (await readElements(canvas))[0];
  const handle = async (name: string) => (await readHandles(canvas))[name];

  await expect(canvas).toHaveAttribute("data-elements", "[]");

  await test.step("a selected shape has eight resize handles and a rotation handle", async () => {
    await page.keyboard.press("2");
    await page.mouse.move(200, 200);
    await page.mouse.down();
    await page.mouse.move(400, 300, { steps: 8 });
    await page.mouse.up();
    await expect.poll(shape).toMatchObject({ x: 200, y: 200, width: 200, height: 100 });
    await expect
      .poll(async () => Object.keys(await readHandles(canvas)))
      .toEqual(["nw", "n", "ne", "e", "se", "s", "sw", "w", "rotate"]);
  });

  await test.step("dragging a corner handle resizes, and the opposite corner stays put", async () => {
    const se = await handle("se");
    await drag(page, se, { x: se.x + 100, y: se.y + 50 });
    await expect.poll(shape).toMatchObject({ x: 200, y: 200, width: 300, height: 150 });
  });

  await test.step("a side handle with Alt resizes from the centre", async () => {
    const east = await handle("e");
    await page.keyboard.down("Alt");
    await drag(page, east, { x: east.x + 50, y: east.y });
    await page.keyboard.up("Alt");
    // 50 more on the right means 50 more on the left too; the height does not change
    await expect.poll(shape).toMatchObject({ x: 150, y: 200, width: 400, height: 150 });
  });

  await test.step("a corner handle with Shift keeps the proportions", async () => {
    const se = await handle("se");
    await page.keyboard.down("Shift");
    await drag(page, se, { x: se.x + 100, y: se.y });
    await page.keyboard.up("Shift");
    // 400 -> 500 wide is a factor of 1.25, so 150 -> 187.5 high
    await expect.poll(shape).toMatchObject({ x: 150, y: 200, width: 500, height: 187.5 });
  });

  await test.step("the round handle rotates the shape around its centre", async () => {
    const { x, y, width, height } = await shape();
    const center = { x: x + width / 2, y: y + height / 2 };
    const rotate = await handle("rotate");
    // from straight above the centre to straight right of it: a quarter turn clockwise
    await drag(page, rotate, { x: center.x + 200, y: center.y });
    await expect.poll(async () => (await shape()).angle).toBeCloseTo(Math.PI / 2, 1);
    // the size and the centre do not change
    const turned = await shape();
    expect(turned.width).toBe(500);
    expect(turned.height).toBe(187.5);
    expect(turned.x + turned.width / 2).toBeCloseTo(center.x, 5);
    expect(turned.y + turned.height / 2).toBeCloseTo(center.y, 5);
  });

  await test.step("Shift snaps the turn to 15 degrees", async () => {
    const { x, y, width, height } = await shape();
    const center = { x: x + width / 2, y: y + height / 2 };
    const rotate = await handle("rotate");
    // the handle is now to the right of the centre; swing it to about 40 degrees below that
    const radius = Math.hypot(rotate.x - center.x, rotate.y - center.y);
    const target = {
      x: center.x + radius * Math.cos((40 * Math.PI) / 180),
      y: center.y + radius * Math.sin((40 * Math.PI) / 180),
    };
    await page.keyboard.down("Shift");
    await drag(page, rotate, target);
    await page.keyboard.up("Shift");
    // 90 + 40 = 130 degrees snaps to 135
    await expect.poll(async () => (await shape()).angle).toBeCloseTo((135 * Math.PI) / 180, 2);
  });
});

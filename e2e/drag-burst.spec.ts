import { expect, test, type Locator } from "@playwright/test";

interface Summary {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function readElements(canvas: Locator): Promise<Summary[]> {
  return JSON.parse((await canvas.getAttribute("data-elements")) ?? "[]") as Summary[];
}

test("a burst of pointer moves in one go still ends exactly where the pointer was let go", async ({
  page,
}) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]");

  await page.keyboard.press("2");
  await page.mouse.move(200, 200);
  await page.mouse.down();
  await page.mouse.move(400, 320, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await readElements(canvas)).length).toBe(1);
  const [start] = await readElements(canvas);

  // Press on the outline of the rectangle, then report 300 positions and let go in the same instant,
  // before any frame is drawn: only what happens on release can apply the last position.
  await page.mouse.move(200, 260);
  await page.mouse.down();
  await canvas.evaluate((el) => {
    const send = (type: string, x: number, y: number) =>
      el.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId: 1,
          pointerType: "mouse",
          isPrimary: true,
          clientX: x,
          clientY: y,
        }),
      );
    for (let i = 1; i <= 300; i++) send("pointermove", 200 + i, 260 + i / 2);
    send("pointerup", 500, 410);
  });
  await page.mouse.up();

  await expect.poll(async () => (await readElements(canvas))[0]?.x).toBeCloseTo(start.x + 300, 5);
  const [moved] = await readElements(canvas);
  expect(moved.y).toBeCloseTo(start.y + 150, 5);

  // the whole drag is one undo step
  await page.keyboard.press("Control+z");
  await expect.poll(async () => (await readElements(canvas))[0]?.x).toBeCloseTo(start.x, 5);
  await page.keyboard.press("Control+Shift+z");
  await expect.poll(async () => (await readElements(canvas))[0]?.x).toBeCloseTo(start.x + 300, 5);
});

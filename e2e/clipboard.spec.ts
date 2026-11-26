import { expect, test, type Locator, type Page } from "@playwright/test";

interface Summary {
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  selected: boolean;
}

async function readElements(canvas: Locator): Promise<Summary[]> {
  return JSON.parse((await canvas.getAttribute("data-elements")) ?? "[]") as Summary[];
}

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 8 });
  await page.mouse.up();
}

test("copies, cuts and pastes shapes, also into another tab", async ({ page, context }) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  const all = () => readElements(canvas);
  const selection = async () => (await all()).flatMap((el, i) => (el.selected ? [i] : []));
  const view = page.viewportSize()!;

  await expect(canvas).toHaveAttribute("data-elements", "[]");
  await page.keyboard.press("2");
  await drag(page, [150, 150], [350, 250]); // a rectangle, 200 x 100
  await page.keyboard.press("4");
  await drag(page, [450, 150], [650, 250]); // an ellipse, 200 x 100
  await expect.poll(async () => (await all()).length).toBe(2);

  await test.step("Ctrl+C then Ctrl+V pastes copies in the middle of the screen and selects them", async () => {
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Control+c");
    await page.keyboard.press("Escape");
    await expect.poll(selection).toEqual([]);

    await page.keyboard.press("Control+v");
    await expect.poll(async () => (await all()).length).toBe(4);
    await expect.poll(selection).toEqual([2, 3]);
    const [rect, ellipse] = (await all()).slice(2);
    expect(rect.type).toBe("rectangle");
    expect(ellipse.type).toBe("ellipse");
    // they keep their distance (the ellipse was 300 to the right) and are centred on the screen
    expect(ellipse.x - rect.x).toBe(300);
    expect(rect.x + 250).toBeCloseTo(view.width / 2, 5); // the pair is 500 wide
    expect(rect.y + 50).toBeCloseTo(view.height / 2, 5); // and 100 high
    // the originals did not move
    expect((await all())[0]).toMatchObject({ x: 150, y: 150 });
  });

  await test.step("pasting again puts the next copy a little to the side, not exactly on top", async () => {
    const before = (await all())[2];
    await page.keyboard.press("Control+v");
    await expect.poll(async () => (await all()).length).toBe(6);
    expect((await all())[4]).toMatchObject({ x: before.x + 20, y: before.y + 20 });
    await expect.poll(selection).toEqual([4, 5]);
  });

  await test.step("Ctrl+X cuts the selection", async () => {
    await page.keyboard.press("Control+x");
    await expect.poll(async () => (await all()).length).toBe(4);
    await expect.poll(selection).toEqual([]);
    await page.keyboard.press("Control+v");
    await expect.poll(async () => (await all()).length).toBe(6);
  });

  await test.step("the copy also arrives in another browser tab, because it is JSON on the clipboard", async () => {
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Control+c");

    const other = await context.newPage();
    await other.goto("/board");
    const otherCanvas = other.getByTestId("board-canvas");
    await other.bringToFront();
    // the new tab opens the board that was saved in this browser: the same 6 shapes. Clear it first,
    // so what arrives by pasting is the only thing on it.
    await expect.poll(async () => (await readElements(otherCanvas)).length).toBe(6);
    await other.keyboard.press("Control+a");
    await other.keyboard.press("Delete");
    await expect.poll(async () => (await readElements(otherCanvas)).length).toBe(0);
    await other.keyboard.press("Control+v");
    await expect.poll(async () => (await readElements(otherCanvas)).length).toBe(6);
    await other.close();
  });
});

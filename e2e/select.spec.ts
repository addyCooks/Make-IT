import { expect, test, type Locator, type Page } from "@playwright/test";

interface Summary {
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  angle?: number;
  selected?: boolean;
}

/** The canvas publishes a short summary of the scene's elements in a data attribute. */
async function readElements(canvas: Locator): Promise<Summary[]> {
  const raw = await canvas.getAttribute("data-elements");
  return JSON.parse(raw ?? "[]") as Summary[];
}

async function drag(
  page: Page,
  from: [number, number],
  to: [number, number],
  options: { steps?: number } = {},
) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: options.steps ?? 8 });
  await page.mouse.up();
}

test("selects, moves and box-selects elements", async ({ page }) => {
  await page.goto("/board");

  const canvas = page.getByTestId("board-canvas");
  const tool = (name: string) => page.getByTestId(`tool-${name}`);
  const all = () => readElements(canvas);
  /** Which of the elements are selected, as a list of indexes (in the order they were drawn). */
  const selection = async () => (await all()).flatMap((el, index) => (el.selected ? [index] : []));

  // The page sets this attribute once it has started up, so key presses and clicks before it would be lost.
  await expect(canvas).toHaveAttribute("data-elements", "[]");

  await test.step("draw three rectangles; a new shape is selected, and the tool goes back to Selection", async () => {
    await page.keyboard.press("2");
    await drag(page, [150, 150], [350, 250]); // A
    await expect.poll(async () => (await all()).length).toBe(1);
    await expect.poll(selection).toEqual([0]);
    await expect(tool("select")).toHaveAttribute("aria-pressed", "true");

    await page.keyboard.press("2");
    await drag(page, [450, 150], [650, 250]); // B
    await page.keyboard.press("2");
    await drag(page, [150, 350], [350, 450]); // C
    await expect.poll(async () => (await all()).length).toBe(3);
    await expect.poll(selection).toEqual([2]); // only the newest
  });

  await test.step("clicking the outline of a shape selects just that shape", async () => {
    await page.mouse.click(150, 200); // A's left edge
    await expect.poll(selection).toEqual([0]);
  });

  await test.step("clicking empty canvas clears the selection", async () => {
    await page.mouse.click(800, 550);
    await expect.poll(selection).toEqual([]);
  });

  await test.step("Shift + click adds a shape, and Shift + click again removes it", async () => {
    await page.mouse.click(150, 200); // A
    await page.keyboard.down("Shift");
    await page.mouse.click(450, 200); // B's left edge
    await page.keyboard.up("Shift");
    await expect.poll(selection).toEqual([0, 1]);

    await page.keyboard.down("Shift");
    await page.mouse.click(450, 200);
    await page.keyboard.up("Shift");
    await expect.poll(selection).toEqual([0]);
  });

  await test.step("dragging a shape moves it", async () => {
    await drag(page, [150, 200], [250, 250]);
    await expect
      .poll(async () => (await all())[0])
      .toMatchObject({ x: 250, y: 200, width: 200, height: 100 });
    // the others stay where they were
    expect((await all())[1]).toMatchObject({ x: 450, y: 150 });
    expect((await all())[2]).toMatchObject({ x: 150, y: 350 });
    await expect.poll(selection).toEqual([0]);
  });

  await test.step("dragging a shape that is part of a selection moves them all", async () => {
    await page.mouse.click(300, 200); // A's top edge: it is selected already
    await page.keyboard.down("Shift");
    await page.mouse.click(550, 150); // B's top edge
    await page.keyboard.up("Shift");
    await expect.poll(selection).toEqual([0, 1]);

    await drag(page, [300, 200], [300, 220]);
    await expect.poll(async () => (await all())[0]).toMatchObject({ x: 250, y: 220 });
    expect((await all())[1]).toMatchObject({ x: 450, y: 170 });
    expect((await all())[2]).toMatchObject({ x: 150, y: 350 });
  });

  await test.step("a click on one of several selected shapes narrows the selection to it", async () => {
    await page.mouse.click(300, 220); // A's top edge
    await expect.poll(selection).toEqual([0]);
  });

  await test.step("dragging a box on empty canvas selects what is completely inside it", async () => {
    // A is now x 250..450, y 220..320 and B is x 450..650, y 170..270; C is x 150..350, y 350..450
    await drag(page, [100, 100], [700, 330]);
    await expect.poll(selection).toEqual([0, 1]);
    // a box that only touches C selects nothing new
    await drag(page, [100, 330], [300, 480]);
    await expect.poll(selection).toEqual([]);
    // the selection box is gone after the drag
    expect(await all()).toHaveLength(3); // and nothing was drawn by it
  });
});

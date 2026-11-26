import { expect, test, type Locator, type Page } from "@playwright/test";

interface Summary {
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  bound?: [boolean, boolean];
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

test("an arrow sticks to the shapes at its ends and follows them", async ({ page }) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  const all = () => readElements(canvas);
  const arrow = async () => (await all()).find((el) => el.type === "arrow")!;

  await expect(canvas).toHaveAttribute("data-elements", "[]");
  await page.keyboard.press("2");
  await drag(page, [150, 200], [250, 300]); // A: x 150..250, y 200..300
  await page.keyboard.press("2");
  await drag(page, [450, 200], [550, 300]); // B: x 450..550, y 200..300

  await test.step("an arrow drawn from one shape to another sticks to both, ending on their outlines", async () => {
    await page.keyboard.press("5");
    await drag(page, [200, 250], [500, 250]); // from inside A to inside B
    await expect.poll(async () => (await arrow())?.bound).toEqual([true, true]);
    const a = await arrow();
    // it starts just right of A's edge (x = 250) and ends just left of B's edge (x = 450)
    expect(a.x).toBeGreaterThan(250);
    expect(a.x).toBeLessThan(260);
    expect(a.x + a.width).toBeGreaterThan(440);
    expect(a.x + a.width).toBeLessThan(450);
    expect(a.height).toBe(0); // level with both centres
  });

  await test.step("when a shape moves, the arrow follows it", async () => {
    await page.mouse.click(500, 200); // B's top edge
    await drag(page, [500, 200], [500, 300]); // B moves down by 100
    await expect
      .poll(async () => (await all()).find((el) => el.x === 450))
      .toMatchObject({ y: 300 });
    // the arrow now slopes down towards B and is still attached at both ends
    await expect.poll(async () => (await arrow()).height).toBeGreaterThan(50);
    expect((await arrow()).bound).toEqual([true, true]);
  });

  await test.step("deleting a shape lets go of the arrow end, which stays where it was", async () => {
    const before = await arrow();
    await page.keyboard.press("Delete"); // B is still selected
    await expect.poll(async () => (await arrow()).bound).toEqual([true, false]);
    const after = await arrow();
    expect(after.x + after.width).toBeCloseTo(before.x + before.width, 5);
    expect(after.y + after.height).toBeCloseTo(before.y + before.height, 5);
  });

  await test.step("moving an arrow on its own lets go of the shapes it was attached to", async () => {
    const a = await arrow();
    const middle: [number, number] = [a.x + a.width / 2, a.y + a.height / 2];
    await page.mouse.click(...middle);
    await drag(page, middle, [middle[0], middle[1] - 60]);
    await expect.poll(async () => (await arrow()).bound).toEqual([false, false]);
    expect((await arrow()).y).toBeCloseTo(a.y - 60, 5);
  });
});

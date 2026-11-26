import { expect, test, type Locator, type Page } from "@playwright/test";

interface Summary {
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  selected: boolean;
  groups: number;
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

test("edits with the keyboard: nudge, select all, group, layers, delete, duplicate", async ({
  page,
}) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  const all = () => readElements(canvas);
  const xs = async () => (await all()).map((el) => Math.round(el.x));
  const selection = async () => (await all()).flatMap((el, i) => (el.selected ? [i] : []));
  const groups = async () => (await all()).map((el) => el.groups);

  await expect(canvas).toHaveAttribute("data-elements", "[]");

  // three rectangles side by side: A at x=150, B at x=300, C at x=450 (each is 100 x 80)
  for (const x of [150, 300, 450]) {
    await page.keyboard.press("2");
    await drag(page, [x, 150], [x + 100, 230]);
  }
  await expect.poll(async () => (await all()).length).toBe(3);

  await test.step("arrow keys move the selected shape by 1, and by 10 with Shift", async () => {
    await expect.poll(selection).toEqual([2]); // C was drawn last
    await page.keyboard.press("ArrowRight");
    await expect.poll(async () => (await all())[2]).toMatchObject({ x: 451, y: 150 });
    await page.keyboard.press("Shift+ArrowDown");
    await expect.poll(async () => (await all())[2]).toMatchObject({ x: 451, y: 160 });
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Shift+ArrowUp");
    await expect.poll(async () => (await all())[2]).toMatchObject({ x: 450, y: 149 });
  });

  await test.step("Ctrl+A selects everything and Escape clears the selection", async () => {
    await page.keyboard.press("Control+a");
    await expect.poll(selection).toEqual([0, 1, 2]);
    await page.keyboard.press("Escape");
    await expect.poll(selection).toEqual([]);
  });

  await test.step("Ctrl+G groups, so one click selects the whole group", async () => {
    await page.mouse.click(150, 190); // A's left edge
    await page.keyboard.down("Shift");
    await page.mouse.click(300, 190); // B's left edge
    await page.keyboard.up("Shift");
    await page.keyboard.press("Control+g");
    await expect.poll(groups).toEqual([1, 1, 0]);

    await page.mouse.click(700, 500); // empty canvas
    await expect.poll(selection).toEqual([]);
    await page.mouse.click(150, 190); // just A...
    await expect.poll(selection).toEqual([0, 1]); // ...but the whole group is selected
    await page.mouse.click(450, 190); // C is not in the group
    await expect.poll(selection).toEqual([2]);
  });

  await test.step("Ctrl+Shift+G ungroups", async () => {
    await page.mouse.click(150, 190);
    await expect.poll(selection).toEqual([0, 1]);
    await page.keyboard.press("Control+Shift+g");
    await expect.poll(groups).toEqual([0, 0, 0]);
    await page.mouse.click(700, 500);
    await page.mouse.click(150, 190);
    await expect.poll(selection).toEqual([0]); // only A now
  });

  await test.step("Ctrl+] and Ctrl+[ move a shape one layer, with Shift all the way", async () => {
    // the order of the list is the order of the layers, back to front
    await page.keyboard.press("Control+Shift+BracketRight");
    await expect.poll(xs).toEqual([300, 450, 150]);
    await expect.poll(selection).toEqual([2]); // A is still the selected one
    await page.keyboard.press("Control+Shift+BracketLeft");
    await expect.poll(xs).toEqual([150, 300, 450]);
    await page.keyboard.press("Control+BracketRight");
    await expect.poll(xs).toEqual([300, 150, 450]);
    await page.keyboard.press("Control+BracketLeft");
    await expect.poll(xs).toEqual([150, 300, 450]);
  });

  await test.step("Ctrl+D duplicates the selection, a little to the side, and selects the copy", async () => {
    await page.keyboard.press("Control+d");
    await expect.poll(async () => (await all()).length).toBe(4);
    await expect
      .poll(async () => (await all())[3])
      .toMatchObject({ x: 160, y: 160, selected: true });
    await expect.poll(selection).toEqual([3]); // only the copy
    expect((await all())[0]).toMatchObject({ x: 150, y: 150 }); // the original did not move
  });

  await test.step("Delete removes the selection", async () => {
    await page.keyboard.press("Delete");
    await expect.poll(async () => (await all()).length).toBe(3);
    await page.mouse.click(300, 190); // B
    await page.keyboard.press("Backspace");
    await expect.poll(xs).toEqual([150, 450]);
    await expect.poll(selection).toEqual([]);
  });

  await test.step("with nothing selected, the board's own shortcuts still stop the browser's (bookmark, find)", async () => {
    await page.mouse.click(700, 500);
    await expect.poll(selection).toEqual([]);
    await page.evaluate(() => {
      (window as unknown as { __prevented: string[] }).__prevented = [];
      window.addEventListener("keydown", (event) => {
        (window as unknown as { __prevented: string[] }).__prevented.push(
          `${event.key}:${event.defaultPrevented}`,
        );
      });
    });
    const count = (await all()).length;
    await page.keyboard.press("Control+d");
    await page.keyboard.press("Control+g");
    await page.keyboard.press("Control+Shift+g");
    await page.keyboard.press("Control+BracketRight");
    const seen = await page.evaluate(
      () => (window as unknown as { __prevented: string[] }).__prevented,
    );
    expect(
      seen.filter((entry) => entry.endsWith(":true")).map((entry) => entry.split(":")[0]),
    ).toEqual(["d", "g", "g", "]"]);
    expect((await all()).length).toBe(count); // and nothing was duplicated
  });
});

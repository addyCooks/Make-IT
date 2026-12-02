import { expect, test, type Locator, type Page } from "@playwright/test";

// Colourful shapes (Phase 15): new shapes get random pastel colours, the style panel has the pastel palette, and a
// Random swatch brings the surprises back (or shuffles the colours of the shapes that are selected).

const PASTELS = ["#fff1a8", "#ffc9de", "#bfe0fd", "#c8efd3", "#ddd0ff", "#ffd6b0"];

interface Summary {
  type: string;
  selected: boolean;
  style: { backgroundColor: string; fillStyle: string };
}

async function readElements(canvas: Locator): Promise<Summary[]> {
  return JSON.parse((await canvas.getAttribute("data-elements")) ?? "[]") as Summary[];
}

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 6 });
  await page.mouse.up();
}

async function open(page: Page) {
  await page.goto("/board?devtools=off");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]"); // the page is ready
  return canvas;
}

/** Draws a rectangle in its own spot: `index` 0 to 5 are side by side. */
async function draw(page: Page, index: number) {
  await page.keyboard.press("2");
  const x = 140 + index * 130;
  await drag(page, [x, 200], [x + 100, 280]);
}

const fills = async (canvas: Locator) =>
  (await readElements(canvas)).map((element) => element.style.backgroundColor);

test("new shapes get a random pastel colour, never the same twice in a row", async ({ page }) => {
  const canvas = await open(page);
  for (let i = 0; i < 6; i++) await draw(page, i);
  await expect.poll(async () => (await fills(canvas)).length).toBe(6);

  const colours = await fills(canvas);
  for (const colour of colours) expect(PASTELS).toContain(colour);
  for (let i = 1; i < colours.length; i++) expect(colours[i]).not.toBe(colours[i - 1]);
  expect(new Set(colours).size).toBeGreaterThanOrEqual(2);
  for (const element of await readElements(canvas)) expect(element.style.fillStyle).toBe("solid");
});

test("an arrow, a line and a text stay without a fill", async ({ page }) => {
  const canvas = await open(page);
  await page.keyboard.press("5");
  await drag(page, [200, 200], [400, 260]);
  await page.keyboard.press("6");
  await drag(page, [200, 320], [400, 380]);
  await expect.poll(async () => (await readElements(canvas)).length).toBe(2);
  for (const element of await readElements(canvas)) {
    expect(element.style.backgroundColor).toBe("transparent");
  }
});

test("the style panel has the pastel palette and a Random swatch, and choosing a colour sets the next shapes", async ({
  page,
}) => {
  const canvas = await open(page);
  await page.keyboard.press("2"); // a drawing tool with nothing selected: the panel is for the next shape
  const swatches = page.locator('[data-testid^="background-swatch-"]');
  const ids = await swatches.evaluateAll((items) =>
    items.map((item) => item.getAttribute("data-testid")!.replace("background-swatch-", "")),
  );
  expect(ids.slice(0, 7)).toEqual(["transparent", ...PASTELS]);
  expect(ids.at(-1)).toBe("random");

  const random = page.getByTestId("background-swatch-random");
  await expect(random).toHaveAttribute("aria-pressed", "true"); // new shapes are random until you choose

  await page.getByTestId("background-swatch-#bfe0fd").click();
  await expect(random).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("background-swatch-#bfe0fd")).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await draw(page, 0);
  await draw(page, 1);
  await expect.poll(async () => (await fills(canvas)).length).toBe(2);
  expect(await fills(canvas)).toEqual(["#bfe0fd", "#bfe0fd"]);

  await page.keyboard.press("Escape"); // let go of the selection, then pick the tool again
  await page.keyboard.press("2");
  await random.click();
  await expect(random).toHaveAttribute("aria-pressed", "true");
  for (let i = 2; i < 5; i++) await draw(page, i);
  await expect.poll(async () => (await fills(canvas)).length).toBe(5);
  const colours = (await fills(canvas)).slice(2);
  for (const colour of colours) expect(PASTELS).toContain(colour);
  for (let i = 1; i < colours.length; i++) expect(colours[i]).not.toBe(colours[i - 1]);
});

test("Random on selected shapes gives each a new pastel, as one undo step", async ({ page }) => {
  const canvas = await open(page);
  await page.keyboard.press("2");
  await page.getByTestId("background-swatch-transparent").click(); // three see-through shapes
  for (let i = 0; i < 3; i++) await draw(page, i);
  await expect.poll(async () => (await fills(canvas)).length).toBe(3);
  expect(await fills(canvas)).toEqual(["transparent", "transparent", "transparent"]);

  await page.keyboard.press("Control+a");
  await page.getByTestId("background-swatch-random").click();
  await expect.poll(async () => (await fills(canvas))[0]).not.toBe("transparent");
  const shuffled = await fills(canvas);
  for (const colour of shuffled) expect(PASTELS).toContain(colour);
  for (let i = 1; i < shuffled.length; i++) expect(shuffled[i]).not.toBe(shuffled[i - 1]);

  await page.keyboard.press("Control+z"); // one step puts all three back
  await expect
    .poll(async () => fills(canvas))
    .toEqual(["transparent", "transparent", "transparent"]);
});

test("a filled shape can be picked by clicking inside it", async ({ page }) => {
  const canvas = await open(page);
  await draw(page, 0);
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await readElements(canvas))[0]?.selected).toBe(false);
  await page.mouse.click(190, 240); // the middle of the first rectangle, not its edge
  await expect.poll(async () => (await readElements(canvas))[0]?.selected).toBe(true);
});

import { readFileSync } from "node:fs";
import { expect, test, type Download, type Locator, type Page } from "@playwright/test";

// Sticky notes (Phase 16): a tool that makes a coloured, slightly tilted note with words on it. The notes are saved,
// can be coloured in the style panel, exported, undone, and arrows can stick to them.

const PASTELS = ["#fff1a8", "#ffc9de", "#bfe0fd", "#c8efd3", "#ddd0ff", "#ffd6b0"];

interface Summary {
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  selected: boolean;
  text?: string;
  bound?: boolean[];
  style: { backgroundColor: string; fontFamily?: string };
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

async function open(page: Page) {
  await page.goto("/board?devtools=off");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]"); // the page is ready
  return canvas;
}

/** Picks the note tool, clicks, types the words and finishes with Escape. */
async function writeNote(page: Page, at: [number, number], words: string) {
  await page.keyboard.press("9");
  await page.mouse.click(...at);
  const editor = page.getByTestId("note-editor");
  await expect(editor).toBeFocused();
  await page.keyboard.type(words);
  await page.keyboard.press("Escape");
  await expect(editor).toBeHidden();
}

const colours = async (canvas: Locator) =>
  (await readElements(canvas)).map((element) => element.style.backgroundColor);

test("the Sticky note tool makes a coloured, tilted note with the words that were typed", async ({
  page,
}) => {
  const canvas = await open(page);
  await expect(page.getByTestId("tool-note")).toBeVisible();

  await writeNote(page, [500, 350], "Buy milk");
  await expect.poll(async () => (await readElements(canvas)).length).toBe(1);

  const [note] = await readElements(canvas);
  expect(note).toMatchObject({
    type: "sticky",
    text: "Buy milk",
    selected: true,
    width: 180,
    height: 180,
  });
  expect(PASTELS).toContain(note.style.backgroundColor);
  expect(Math.abs(note.angle)).toBeGreaterThan(0.008); // never perfectly straight
  expect(Math.abs(note.angle)).toBeLessThan(0.0525); // and never more than three degrees
  // like after any shape, the tool goes back to Selection
  await expect(page.getByTestId("tool-select")).toHaveAttribute("aria-pressed", "true");
});

test("the N key picks the tool too, and a note with no words is not kept", async ({ page }) => {
  const canvas = await open(page);
  await page.keyboard.press("n");
  await expect(page.getByTestId("tool-note")).toHaveAttribute("aria-pressed", "true");
  await page.mouse.click(400, 300);
  await expect(page.getByTestId("note-editor")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("note-editor")).toBeHidden();
  expect(await readElements(canvas)).toEqual([]);
});

test("every new note is a random pastel, never the same as the one before", async ({ page }) => {
  const canvas = await open(page);
  for (let i = 0; i < 5; i++) await writeNote(page, [200 + i * 190, 300], `Note ${i + 1}`);
  await expect.poll(async () => (await readElements(canvas)).length).toBe(5);

  const all = await colours(canvas);
  for (const colour of all) expect(PASTELS).toContain(colour);
  for (let i = 1; i < all.length; i++) expect(all[i]).not.toBe(all[i - 1]);
  expect(new Set(all).size).toBeGreaterThanOrEqual(2);
});

test("a double-click edits the words of a note, and taking them all out deletes it", async ({
  page,
}) => {
  const canvas = await open(page);
  await writeNote(page, [500, 350], "First");
  await expect.poll(async () => (await readElements(canvas))[0]?.text).toBe("First");

  await page.mouse.dblclick(500, 350);
  const editor = page.getByTestId("note-editor");
  await expect(editor).toHaveValue("First");
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Second");
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await readElements(canvas))[0]?.text).toBe("Second");
  expect(await readElements(canvas)).toHaveLength(1);

  await page.mouse.dblclick(500, 350);
  await expect(editor).toHaveValue("Second");
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await readElements(canvas)).length).toBe(0);
});

test("the style panel offers the six pastels for a note, and nothing for strokes", async ({
  page,
}) => {
  const canvas = await open(page);
  await writeNote(page, [500, 350], "Colour me");
  await expect.poll(async () => (await readElements(canvas)).length).toBe(1);

  const swatches = page.locator('[data-testid^="background-swatch-"]');
  const ids = await swatches.evaluateAll((items) =>
    items.map((item) => item.getAttribute("data-testid")!.replace("background-swatch-", "")),
  );
  expect(ids).toEqual([...PASTELS, "random"]); // no "transparent": a note is always on paper
  await expect(page.getByTestId("stroke-hex")).toHaveCount(0);

  await page.getByTestId("background-swatch-#ffc9de").click();
  await expect.poll(async () => (await colours(canvas))[0]).toBe("#ffc9de");

  await page.getByTestId("background-swatch-random").click();
  await expect.poll(async () => PASTELS.includes((await colours(canvas))[0])).toBe(true);

  await page.keyboard.press("Control+z"); // the random colour was one step
  await expect.poll(async () => (await colours(canvas))[0]).toBe("#ffc9de");
});

test("a colour chosen with the tool picked is the colour of the next note", async ({ page }) => {
  const canvas = await open(page);
  await page.keyboard.press("9"); // a drawing tool with nothing selected: the panel is for the next note
  await page.getByTestId("background-swatch-#bfe0fd").click();
  await page.mouse.click(500, 350);
  await expect(page.getByTestId("note-editor")).toBeFocused();
  await page.keyboard.type("Blue one");
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await colours(canvas))[0]).toBe("#bfe0fd");
});

test("a note can be moved by dragging, and undo takes it away in one step", async ({ page }) => {
  const canvas = await open(page);
  await writeNote(page, [500, 350], "Move me");
  await expect.poll(async () => (await readElements(canvas)).length).toBe(1);
  const before = (await readElements(canvas))[0];

  await drag(page, [500, 350], [620, 410]);
  await expect.poll(async () => (await readElements(canvas))[0].x).toBeGreaterThan(before.x + 100);
  const moved = (await readElements(canvas))[0];
  expect(moved.x - before.x).toBeCloseTo(120, 0);
  expect(moved.y - before.y).toBeCloseTo(60, 0);

  await page.keyboard.press("Control+z"); // the move
  await expect.poll(async () => (await readElements(canvas))[0].x).toBeCloseTo(before.x, 0);
  await page.keyboard.press("Control+z"); // the whole note, words and all
  await expect.poll(async () => (await readElements(canvas)).length).toBe(0);
  await page.keyboard.press("Control+Shift+z");
  await expect.poll(async () => (await readElements(canvas))[0]?.text).toBe("Move me");
});

test("an arrow can stick to a note, and a note can be duplicated", async ({ page }) => {
  const canvas = await open(page);
  await writeNote(page, [600, 350], "Queue");
  await expect.poll(async () => (await readElements(canvas)).length).toBe(1);

  await page.keyboard.press("5");
  await drag(page, [250, 350], [600, 350]);
  await expect.poll(async () => (await readElements(canvas)).length).toBe(2);
  const arrow = (await readElements(canvas)).find((element) => element.type === "arrow");
  expect(arrow?.bound).toEqual([false, true]);

  await page.mouse.click(600, 330); // select the note again
  await page.keyboard.press("Control+d");
  await expect
    .poll(async () => (await readElements(canvas)).filter((e) => e.type === "sticky").length)
    .toBe(2);
});

test("notes are saved in the browser, in a file, and in an SVG picture", async ({ page }) => {
  const canvas = await open(page);
  await writeNote(page, [500, 350], "Keep me");
  await expect.poll(async () => (await readElements(canvas)).length).toBe(1);
  const colour = (await colours(canvas))[0];
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");

  await test.step("a reload brings the note back, with its words and colour", async () => {
    await page.reload();
    await expect.poll(async () => (await readElements(canvas)).length).toBe(1);
    const [note] = await readElements(canvas);
    expect(note).toMatchObject({ type: "sticky", text: "Keep me" });
    expect(note.style.backgroundColor).toBe(colour);
  });

  const download = async (button: Locator): Promise<{ file: Download; text: string }> => {
    const [file] = await Promise.all([page.waitForEvent("download"), button.click()]);
    return { file, text: readFileSync((await file.path())!, "utf8") };
  };

  let saved: string;
  await test.step("Save to file keeps the note, and Open file puts it back", async () => {
    await page.getByTestId("menu-button").click();
    const { file, text } = await download(page.getByTestId("menu-save"));
    expect(JSON.parse(text).elements[0]).toMatchObject({ type: "sticky", text: "Keep me" });
    saved = (await file.path())!;

    await page.getByTestId("menu-button").click();
    await page.getByTestId("menu-clear").click();
    await page.getByTestId("clear-confirm").click();
    await expect.poll(async () => (await readElements(canvas)).length).toBe(0);
    await page.getByTestId("import-input").setInputFiles(saved);
    await expect.poll(async () => (await readElements(canvas)).length).toBe(1);
    expect((await readElements(canvas))[0]).toMatchObject({ type: "sticky", text: "Keep me" });
  });

  await test.step("the SVG picture has the paper colour and the words", async () => {
    await page.getByTestId("menu-button").click();
    await page.getByTestId("menu-export").click();
    const { text } = await download(page.getByTestId("export-svg"));
    expect(text).toContain(colour);
    expect(text).toContain("Keep me");
  });
});

test("a note written by one person shows up for the other, with its words and colour", async ({
  browser,
}) => {
  const person = async (url: string) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    await page.goto(url);
    const canvas = page.getByTestId("board-canvas");
    await expect(canvas).toHaveAttribute("data-element-count", /\d+/);
    return { page, canvas };
  };

  const ada = await person("/board?devtools=off");
  await writeNote(ada.page, [300, 300], "From Ada");
  await expect(ada.canvas).toHaveAttribute("data-element-count", "1");
  await ada.page.getByTestId("share-button").click();
  await expect(ada.page).toHaveURL(/\?.*room=/);
  await expect(ada.page.getByTestId("connection-status")).toHaveAttribute(
    "data-status",
    "connected",
  );

  const link = ada.page.url() + (ada.page.url().includes("devtools") ? "" : "&devtools=off");
  const grace = await person(link);
  await expect(grace.page.getByTestId("connection-status")).toHaveAttribute(
    "data-status",
    "connected",
  );
  await expect(grace.canvas).toHaveAttribute("data-element-count", "1");
  expect((await readElements(grace.canvas))[0]).toMatchObject({ type: "sticky", text: "From Ada" });

  // the board opened centred on Ada's note, so write far from it, on empty paper
  await writeNote(grace.page, [1000, 620], "From Grace");
  await expect(grace.canvas).toHaveAttribute("data-element-count", "2");
  await expect(ada.canvas).toHaveAttribute("data-element-count", "2");
  const seen = await readElements(ada.canvas);
  expect(seen.map((element) => element.text)).toEqual(["From Ada", "From Grace"]);
  for (const note of seen) expect(PASTELS).toContain(note.style.backgroundColor);
});

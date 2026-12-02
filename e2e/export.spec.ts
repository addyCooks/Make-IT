import { readFileSync } from "node:fs";
import { expect, test, type Download, type Locator, type Page } from "@playwright/test";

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

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 8 });
  await page.mouse.up();
}

const withoutSelection = (elements: Summary[]) => elements.map((e) => ({ ...e, selected: false }));

/** Clicks a button that starts a download and gives back the file. */
async function downloadFrom(
  page: Page,
  button: Locator,
): Promise<{ download: Download; bytes: Buffer }> {
  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  return { download, bytes: readFileSync((await download.path())!) };
}

/** The size of a PNG, and the colour of its top-left pixel (red, green, blue, alpha), read in the browser. */
async function pngInfo(page: Page, bytes: Buffer) {
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    return {
      width: image.width,
      height: image.height,
      corner: Array.from(ctx.getImageData(0, 0, 1, 1).data),
    };
  }, bytes.toString("base64"));
}

async function openMenu(page: Page) {
  await page.getByTestId("menu-button").click();
}

async function openExportDialog(page: Page) {
  await openMenu(page);
  await page.getByTestId("menu-export").click();
  await expect(page.getByTestId("export-dialog")).toBeVisible();
}

test("saves the board to a .makeit file, clears it with a confirmation, and opens the file again", async ({
  page,
}) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  const all = () => readElements(canvas);
  await expect(canvas).toHaveAttribute("data-elements", "[]");

  await page.keyboard.press("2");
  await drag(page, [300, 200], [500, 300]);
  await page.keyboard.press("4");
  await drag(page, [600, 200], [750, 300]);
  await page.keyboard.press("8");
  await page.mouse.click(320, 400);
  await page.keyboard.type("Hi");
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await all()).length).toBe(3);
  const original = withoutSelection(await all());

  let file: string;
  await test.step("Save to file downloads a .makeit file with the three elements in it", async () => {
    await openMenu(page);
    const { download, bytes } = await downloadFrom(page, page.getByTestId("menu-save"));
    expect(download.suggestedFilename()).toMatch(/^make-it-board-\d{4}-\d{2}-\d{2}.makeit$/);
    const data = JSON.parse(bytes.toString("utf8"));
    expect(data).toMatchObject({ type: "makeit", version: 1 });
    expect(data.elements.map((e: { type: string }) => e.type)).toEqual([
      "rectangle",
      "ellipse",
      "text",
    ]);
    file = (await download.path())!;
  });

  await test.step("Clear canvas asks first, and Cancel keeps everything", async () => {
    await openMenu(page);
    await page.getByTestId("menu-clear").click();
    await expect(page.getByTestId("clear-dialog")).toBeVisible();
    await page.getByTestId("clear-cancel").click();
    await expect(page.getByTestId("clear-dialog")).toBeHidden();
    expect(await all()).toHaveLength(3);
  });

  await test.step("confirming clears the board, and Ctrl+Z brings it back", async () => {
    await openMenu(page);
    await page.getByTestId("menu-clear").click();
    await page.getByTestId("clear-confirm").click();
    await expect.poll(async () => (await all()).length).toBe(0);
    await page.keyboard.press("Control+z");
    await expect.poll(async () => (await all()).length).toBe(3);
    await page.keyboard.press("Control+Shift+z");
    await expect.poll(async () => (await all()).length).toBe(0);
  });

  await test.step("Open file puts the saved board back, as it was, and can be undone", async () => {
    await page.getByTestId("import-input").setInputFiles(file);
    await expect.poll(async () => (await all()).length).toBe(3);
    expect(withoutSelection(await all())).toEqual(original);
    await page.keyboard.press("Control+z");
    await expect.poll(async () => (await all()).length).toBe(0);
  });
});

test("says clearly what is wrong with a file that cannot be opened, and leaves the board alone", async ({
  page,
}) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  const toast = page.getByTestId("toast");
  const input = page.getByTestId("import-input");
  await expect(canvas).toHaveAttribute("data-elements", "[]");
  await page.keyboard.press("2");
  await drag(page, [300, 200], [500, 300]);
  await expect.poll(async () => (await readElements(canvas)).length).toBe(1);

  const upload = (name: string, content: string) =>
    input.setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(content) });

  await test.step("a file that is not JSON", async () => {
    await upload("notes.makeit", "just some words");
    await expect(toast).toBeVisible();
    await expect(toast).toContainText(/isn't a Make IT board/i);
    await expect(toast).toContainText(/notes\.makeit/);
  });

  await test.step("a Make IT file with one broken element says which", async () => {
    const broken = JSON.stringify({
      type: "makeit",
      version: 1,
      elements: [{ id: "a", type: "rectangle", x: "left", y: 0, width: 10, height: 10 }],
    });
    await upload("broken.makeit", broken);
    await expect(toast).toContainText(/element 1/i);
    await expect(toast).toContainText(/x must be a number/i);
  });

  await test.step("a file from a newer version of Make IT", async () => {
    await upload("future.makeit", JSON.stringify({ type: "makeit", version: 42, elements: [] }));
    await expect(toast).toContainText(/newer version/i);
  });

  await test.step("the board was not touched, and the message can be dismissed", async () => {
    expect(await readElements(canvas)).toHaveLength(1);
    await toast.getByRole("button", { name: "Dismiss" }).click();
    await expect(toast).toBeHidden();
  });
});

test("exports a PNG at 1x, 2x and 3x, with or without the background, in either theme", async ({
  page,
}) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]");
  await page.keyboard.press("2");
  await drag(page, [300, 200], [500, 300]); // 200 x 100, with a margin of 16 + 2 on every side

  await openExportDialog(page);
  const dialog = page.getByTestId("export-dialog");
  const png = page.getByTestId("export-png");

  await test.step("the picture is as big as the drawing plus its margin, times the scale", async () => {
    const sizes: Array<[number, number]> = [];
    for (const scale of [1, 2, 3]) {
      await page.getByTestId(`export-scale-${scale}`).check();
      const { download, bytes } = await downloadFrom(page, png);
      expect(download.suggestedFilename()).toMatch(/^make-it-board-\d{4}-\d{2}-\d{2}\.png$/);
      const info = await pngInfo(page, bytes);
      sizes.push([info.width, info.height]);
    }
    expect(sizes).toEqual([
      [236, 136],
      [472, 272],
      [708, 408],
    ]);
  });

  await page.getByTestId("export-scale-1").check();

  await test.step("with the background, the corner is white; without it, it is see-through", async () => {
    await expect(page.getByTestId("export-background")).toBeChecked();
    const withPaper = await pngInfo(page, (await downloadFrom(page, png)).bytes);
    expect(withPaper.corner).toEqual([255, 255, 255, 255]);

    await page.getByTestId("export-background").uncheck();
    const withoutPaper = await pngInfo(page, (await downloadFrom(page, png)).bytes);
    expect(withoutPaper.corner[3]).toBe(0);
  });

  await test.step("the dark theme gives the dark paper colour", async () => {
    await page.getByTestId("export-background").check();
    await page.getByTestId("export-dark").check();
    const dark = await pngInfo(page, (await downloadFrom(page, png)).bytes);
    expect(dark.corner).toEqual([18, 18, 18, 255]);
  });

  await dialog.getByTestId("export-close").click();
  await expect(dialog).toBeHidden();
});

test("exports an SVG, and can export only what is selected", async ({ page }) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]");
  await page.keyboard.press("2");
  await drag(page, [300, 200], [500, 300]); // A
  await page.keyboard.press("2");
  await drag(page, [700, 400], [900, 500]); // B
  await page.keyboard.press("8");
  await page.mouse.click(320, 420);
  await page.keyboard.type("label");
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await readElements(canvas)).length).toBe(3);

  await page.mouse.click(300, 250); // select A by its left edge
  await expect
    .poll(async () => (await readElements(canvas)).filter((e) => e.selected).length)
    .toBe(1);

  await openExportDialog(page);
  const svgButton = page.getByTestId("export-svg");

  const everything = (await downloadFrom(page, svgButton)).bytes.toString("utf8");
  expect(everything.startsWith("<?xml")).toBe(true);
  expect(everything).toContain("<svg");
  expect(everything).toContain("<path");
  expect(everything).toContain(">label</text>");
  const groups = (svg: string) => svg.match(/<g[ >]/g)?.length ?? 0;
  expect(groups(everything)).toBe(3);

  await test.step("only the selected shape", async () => {
    await page.getByTestId("export-selected").check();
    const { download, bytes } = await downloadFrom(page, svgButton);
    expect(download.suggestedFilename()).toMatch(/^make-it-selection-/);
    const only = bytes.toString("utf8");
    expect(groups(only)).toBe(1);
    expect(only).not.toContain("label");
    expect(only.length).toBeLessThan(everything.length);
  });

  await test.step("the picture is smaller too, for a PNG", async () => {
    await page.getByTestId("export-scale-1").check();
    const info = await pngInfo(
      page,
      (await downloadFrom(page, page.getByTestId("export-png"))).bytes,
    );
    expect([info.width, info.height]).toEqual([236, 136]);
  });
});

test("the export dialog on an empty board, and with nothing selected", async ({ page }) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]");

  await openExportDialog(page);
  await expect(page.getByTestId("export-png")).toBeDisabled();
  await expect(page.getByTestId("export-svg")).toBeDisabled();
  await expect(page.getByTestId("export-rea")).toBeDisabled();
  await expect(page.getByTestId("export-dialog")).toContainText(/nothing to export/i);
  await expect(page.getByTestId("export-selected")).toBeDisabled();

  await page.keyboard.press("Escape");
  await expect(page.getByTestId("export-dialog")).toBeHidden();
});

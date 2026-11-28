import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";

interface Summary {
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
}

async function readElements(canvas: Locator): Promise<Summary[]> {
  return JSON.parse((await canvas.getAttribute("data-elements")) ?? "[]") as Summary[];
}

/** How wide the browser measures text in the bundled handwriting font. */
const kalamWidth = (page: Page, text: string, size = 20) =>
  page.evaluate(
    ([t, s]) => {
      const ctx = document.createElement("canvas").getContext("2d")!;
      ctx.font = `${s}px "Kalam"`;
      return ctx.measureText(t as string).width;
    },
    [text, size],
  );

const fontIsLoaded = (page: Page) => page.evaluate(() => document.fonts.check('20px "Kalam"'));

/** A .rea file with one hand-font text whose box has the wrong size, like one made with another font. */
const oldFile = (text: string) =>
  JSON.stringify({
    type: "rea",
    version: 1,
    elements: [
      {
        id: "old-text",
        type: "text",
        x: 100,
        y: 100,
        width: 10,
        height: 10,
        text,
        fontSize: 20,
        fontFamily: "hand",
      },
    ],
  });

async function putSavedBoard(page: Page, text: string) {
  await page.evaluate(
    (saved) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("rea", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("boards");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const transaction = request.result.transaction("boards", "readwrite");
          transaction.objectStore("boards").put(saved, "current");
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
        };
      }),
    text,
  );
}

test("text is measured and drawn with the bundled handwriting font", async ({ page }) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]");

  // the font is fetched as soon as the board opens, not only when text first needs it
  await expect.poll(() => fontIsLoaded(page)).toBe(true);

  await page.keyboard.press("8");
  await page.mouse.click(300, 300);
  await page.keyboard.type("Hello board");
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await readElements(canvas))[0]?.text).toBe("Hello board");

  const [text] = await readElements(canvas);
  expect(text.width).toBeCloseTo(await kalamWidth(page, "Hello board"), 1);
  expect(text.height).toBeCloseTo(25, 5);
});

test("a saved board with text boxes sized for another font is fitted to the bundled one", async ({
  page,
}) => {
  await page.goto("/board");
  await expect(page.getByTestId("board-canvas")).toHaveAttribute("data-elements", "[]");
  await putSavedBoard(page, oldFile("Hello old board"));

  await page.reload();
  const canvas = page.getByTestId("board-canvas");
  await expect
    .poll(async () => (await readElements(canvas))[0]?.width)
    .toBeCloseTo(await kalamWidth(page, "Hello old board"), 1);
  expect((await readElements(canvas))[0].height).toBeCloseTo(25, 5);
});

test("opening a file fits its text boxes to the bundled font too", async ({ page }) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]");
  // the board waits at most 2 seconds for the font; on a busy computer it can take longer, so wait for it here
  await page.waitForFunction(() => document.fonts.check('20px "Kalam"'), null, { timeout: 30_000 });

  await page.getByTestId("import-input").setInputFiles({
    name: "old.rea",
    mimeType: "application/json",
    buffer: Buffer.from(oldFile("Imported words")),
  });
  await expect
    .poll(async () => (await readElements(canvas))[0]?.width)
    .toBeCloseTo(await kalamWidth(page, "Imported words"), 1);
});

test("an exported SVG carries the font, so it looks the same on any computer", async ({ page }) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]");
  await page.keyboard.press("8");
  await page.mouse.click(300, 300);
  await page.keyboard.type("Carry me");
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await readElements(canvas)).length).toBe(1);

  await page.getByTestId("menu-button").click();
  await page.getByTestId("menu-export").click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("export-svg").click(),
  ]);
  const svg = readFileSync((await download.path())!, "utf8");

  expect(svg).toContain("@font-face");
  expect(svg).toContain('font-family:"Kalam"');
  const base64 = svg.match(/data:font\/woff2;base64,([A-Za-z0-9+/=]+)/)?.[1];
  expect(base64).toBeTruthy();
  // it is a real woff2 font file ("wOF2" at the start), and the browser accepts it as a font
  expect(Buffer.from(base64!, "base64").subarray(0, 4).toString("latin1")).toBe("wOF2");
  const accepted = await page.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const face = new FontFace("EmbeddedCheck", bytes);
    await face.load();
    return face.status;
  }, base64!);
  expect(accepted).toBe("loaded");
  // the text still names the font, with fallbacks behind it
  expect(svg).toMatch(/<text[^>]*font-family="'Kalam', /);
});

test("an SVG without any text has no font inside it", async ({ page }) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]");
  await page.keyboard.press("2");
  await page.mouse.move(300, 200);
  await page.mouse.down();
  await page.mouse.move(450, 300, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await readElements(canvas)).length).toBe(1);

  await page.getByTestId("menu-button").click();
  await page.getByTestId("menu-export").click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("export-svg").click(),
  ]);
  const svg = readFileSync((await download.path())!, "utf8");
  expect(svg).not.toContain("@font-face");
  expect(svg.length).toBeLessThan(40_000);
});

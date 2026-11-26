import { expect, test, type Locator, type Page } from "@playwright/test";

interface Summary {
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  selected: boolean;
  style: { strokeColor: string; strokeWidth: number };
}

/** The elements without which one is selected: the selection is not saved. */
const withoutSelection = (elements: Summary[]) =>
  elements.map((element) => ({ ...element, selected: false }));

async function readElements(canvas: Locator): Promise<Summary[]> {
  return JSON.parse((await canvas.getAttribute("data-elements")) ?? "[]") as Summary[];
}

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 8 });
  await page.mouse.up();
}

/** Writes text straight into the board's IndexedDB, like an older or damaged save would be. */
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

async function readSaved(page: Page, key: string): Promise<string | null> {
  return page.evaluate(
    (name) =>
      new Promise<string | null>((resolve, reject) => {
        const request = indexedDB.open("rea", 1);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const get = request.result.transaction("boards").objectStore("boards").get(name);
          get.onsuccess = () => resolve((get.result as string | undefined) ?? null);
          get.onerror = () => reject(get.error);
        };
      }),
    key,
  );
}

test("the board is saved in the browser and comes back after a reload", async ({ page }) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  const status = page.getByTestId("save-status");
  const all = () => readElements(canvas);

  await expect(canvas).toHaveAttribute("data-elements", "[]");

  await test.step("drawings, the view and the last used style are saved", async () => {
    await page.keyboard.press("2");
    await page.getByTestId("stroke-swatch-#e03131").click();
    await page.getByTestId("option-strokeWidth-4").click();
    await drag(page, [250, 200], [450, 300]);
    await page.keyboard.press("4");
    await drag(page, [500, 200], [650, 300]);
    await expect.poll(async () => (await all()).length).toBe(2);
    await page.mouse.wheel(60, 90); // pans the view

    await expect(status).toHaveAttribute("data-status", "saved");
  });

  const before = await all();
  const viewportBefore = await canvas.getAttribute("data-viewport");
  expect(JSON.parse(viewportBefore!)).not.toMatchObject({ x: 0, y: 0 }); // it really was moved

  await test.step("after a reload everything is back", async () => {
    await page.reload();
    await expect.poll(async () => (await all()).length).toBe(2);
    expect(withoutSelection(await all())).toEqual(withoutSelection(before));
    await expect.poll(async () => canvas.getAttribute("data-viewport")).toBe(viewportBefore);
  });

  await test.step("and new shapes still start with the style that was used last", async () => {
    await page.keyboard.press("2");
    await drag(page, [250, 400], [400, 480]);
    await expect
      .poll(async () => (await all())[2]?.style)
      .toMatchObject({ strokeColor: "#e03131", strokeWidth: 4 });
  });
});

test("a deleted shape stays deleted after a reload", async ({ page }) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  const status = page.getByTestId("save-status");

  await expect(canvas).toHaveAttribute("data-elements", "[]");
  await page.keyboard.press("2");
  await drag(page, [250, 200], [450, 300]);
  await expect(status).toHaveAttribute("data-status", "saved");
  await page.keyboard.press("Delete"); // the new shape is selected
  await expect.poll(async () => (await readElements(canvas)).length).toBe(0);
  await expect(status).toHaveAttribute("data-status", "saved");

  await page.reload();
  await expect(canvas).toHaveAttribute("data-viewport", /.+/);
  await page.waitForTimeout(300);
  expect(await readElements(canvas)).toEqual([]);
});

test("a saved board that cannot be read is kept as a backup and explained", async ({ page }) => {
  await page.goto("/board");
  await expect(page.getByTestId("board-canvas")).toHaveAttribute("data-elements", "[]");
  const newer = JSON.stringify({ type: "rea", version: 99, elements: [] });
  await putSavedBoard(page, newer);

  await page.reload();
  const message = page.getByTestId("toast");
  await expect(message).toBeVisible();
  await expect(message).toContainText(/couldn't restore|could not restore/i);
  await expect(message).toContainText(/newer version/i);
  expect(await readSaved(page, "backup")).toBe(newer); // kept, not overwritten

  await message.getByRole("button", { name: /dismiss|close/i }).click();
  await expect(message).toBeHidden();
});

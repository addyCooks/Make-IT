import { expect, test, type Locator, type Page } from "@playwright/test";
import { generateStressShapes, stressArea } from "../src/lib/dev/stress";
import { serializeScene } from "../src/lib/export/file";

const COUNT = 1500;

async function openBigBoard(page: Page): Promise<Locator> {
  await page.setViewportSize({ width: 1280, height: 720 });
  const shapes = generateStressShapes(COUNT, {
    seed: 5,
    area: stressArea(COUNT, { x: 0, y: 0 }),
    idPrefix: "c-",
  });
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]");
  await page.getByTestId("import-input").setInputFiles({
    name: "big.rea",
    mimeType: "application/json",
    buffer: Buffer.from(serializeScene(shapes, { now: new Date(0) })),
  });
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-element-count")))
    .toBe(COUNT);
  await page.getByTestId("zoom-indicator").click(); // 100%, centred on the middle of the board
  return canvas;
}

const drawn = async (canvas: Locator) => Number(await canvas.getAttribute("data-drawn"));

async function pan(page: Page, canvas: Locator, dx: number, dy: number) {
  await canvas.evaluate(
    (el, delta) => {
      const r = el.getBoundingClientRect();
      el.dispatchEvent(
        new WheelEvent("wheel", {
          bubbles: true,
          cancelable: true,
          clientX: r.left + r.width / 2,
          clientY: r.top + r.height / 2,
          deltaX: delta.dx,
          deltaY: delta.dy,
          deltaMode: 0,
        }),
      );
    },
    { dx, dy },
  );
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

test("only the shapes that are on screen are drawn", async ({ page }) => {
  const canvas = await openBigBoard(page);
  // the view was just reset to 100%: wait for the board to be drawn that way (on a busy computer it takes a moment)
  await expect.poll(() => drawn(canvas)).toBeLessThan(COUNT / 4);
  expect(await drawn(canvas)).toBeGreaterThan(10);
});

test("panning away from every shape draws nothing, and panning back draws the same shapes again", async ({
  page,
}) => {
  const canvas = await openBigBoard(page);
  const before = await drawn(canvas);

  await pan(page, canvas, 20000, 20000); // far beyond the edge of the board
  expect(await drawn(canvas)).toBe(0);

  await pan(page, canvas, -20000, -20000);
  expect(await drawn(canvas)).toBe(before);
});

test("zooming out brings more shapes into view", async ({ page }) => {
  const canvas = await openBigBoard(page);
  const before = await drawn(canvas);
  await canvas.evaluate((el) => {
    const r = el.getBoundingClientRect();
    el.dispatchEvent(
      new WheelEvent("wheel", {
        bubbles: true,
        cancelable: true,
        clientX: r.left + r.width / 2,
        clientY: r.top + r.height / 2,
        deltaY: 400,
        deltaMode: 0,
        ctrlKey: true,
      }),
    );
  });
  await expect.poll(() => drawn(canvas)).toBeGreaterThan(before);
});

test("a shape being drawn stays visible while the board is big", async ({ page }) => {
  const canvas = await openBigBoard(page);
  const box = (await canvas.boundingBox())!;
  await page.keyboard.press("r");
  const before = await drawn(canvas);
  await page.mouse.move(box.x + 100, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 220, box.y + 180, { steps: 4 });
  const during = await drawn(canvas);
  await page.mouse.up();
  expect(during).toBeGreaterThanOrEqual(before + 1);
});

test("a big board publishes how many shapes it has, but not a description of each one", async ({
  page,
}) => {
  const canvas = await openBigBoard(page);
  await expect(canvas).toHaveAttribute("data-element-count", String(COUNT));
  expect(JSON.parse((await canvas.getAttribute("data-elements")) ?? "null")).toEqual([]);
});

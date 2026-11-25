import { expect, test, type Locator } from "@playwright/test";

interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

/** The canvas publishes its current viewport in a data attribute after each redraw. */
async function readViewport(canvas: Locator): Promise<Viewport> {
  const raw = await canvas.getAttribute("data-viewport");
  return JSON.parse(raw ?? "{}") as Viewport;
}

test("pans and zooms the infinite canvas", async ({ page }) => {
  await page.goto("/board");

  const canvas = page.getByTestId("board-canvas");
  const zoomIndicator = page.getByTestId("zoom-indicator");
  await expect(canvas).toBeVisible();
  await expect(zoomIndicator).toHaveText("100%");

  const box = await canvas.boundingBox();
  if (!box) throw new Error("the canvas has no size");
  const cursor = { x: 400, y: 300 }; // a point on the canvas
  const moveTo = (x: number, y: number) => page.mouse.move(box.x + x, box.y + y);

  await test.step("starts at the origin with the grid on", async () => {
    await expect.poll(() => readViewport(canvas)).toEqual({ x: 0, y: 0, zoom: 1 });
    await expect(page.getByTestId("grid-toggle")).toHaveAttribute("aria-pressed", "true");
  });

  await test.step("zooms in with Ctrl + wheel, centred on the cursor", async () => {
    await moveTo(cursor.x, cursor.y);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -300);
    await page.keyboard.up("Control");

    await expect(zoomIndicator).not.toHaveText("100%");
    await expect.poll(async () => (await readViewport(canvas)).zoom).toBeGreaterThan(1.5);
    const viewport = await readViewport(canvas);
    expect(viewport.zoom).toBeLessThan(2);
    // the scene point that was under the cursor (400, 300) is still under it
    expect(viewport.x + cursor.x / viewport.zoom).toBeCloseTo(cursor.x, 3);
    expect(viewport.y + cursor.y / viewport.zoom).toBeCloseTo(cursor.y, 3);
  });

  await test.step("stops at the zoom limits, 3000% and 10%", async () => {
    await page.keyboard.down("Control");
    for (let i = 0; i < 20; i++) await page.mouse.wheel(0, -300);
    await expect(zoomIndicator).toHaveText("3000%");
    for (let i = 0; i < 40; i++) await page.mouse.wheel(0, 300);
    await expect(zoomIndicator).toHaveText("10%");
    await page.keyboard.up("Control");
  });

  await test.step("the zoom indicator resets the zoom to 100%", async () => {
    await zoomIndicator.click();
    await expect(zoomIndicator).toHaveText("100%");
    await expect.poll(async () => (await readViewport(canvas)).zoom).toBe(1);
  });

  await test.step("pans with Space + drag", async () => {
    const before = await readViewport(canvas);
    await moveTo(200, 200);
    await page.keyboard.down("Space");
    await page.mouse.down();
    await page.mouse.move(box.x + 300, box.y + 250, { steps: 5 });
    await page.mouse.up();
    await page.keyboard.up("Space");

    // dragging right and down moves the content right and down, so the view moves left and up
    await expect.poll(async () => (await readViewport(canvas)).x).toBeCloseTo(before.x - 100, 3);
    await expect.poll(async () => (await readViewport(canvas)).y).toBeCloseTo(before.y - 50, 3);
  });

  await test.step("pans with the middle mouse button", async () => {
    const before = await readViewport(canvas);
    await moveTo(300, 300);
    await page.mouse.down({ button: "middle" });
    await page.mouse.move(box.x + 240, box.y + 300, { steps: 5 });
    await page.mouse.up({ button: "middle" });

    await expect.poll(async () => (await readViewport(canvas)).x).toBeCloseTo(before.x + 60, 3);
  });

  await test.step("pans with a plain scroll (like a trackpad)", async () => {
    const before = await readViewport(canvas);
    await moveTo(cursor.x, cursor.y);
    await page.mouse.wheel(0, 100);

    // scrolling down shows what is further down
    await expect.poll(async () => (await readViewport(canvas)).y).toBeCloseTo(before.y + 100, 3);
  });

  await test.step("turns the grid off and on", async () => {
    const toggle = page.getByTestId("grid-toggle");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
  });
});

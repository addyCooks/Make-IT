import { expect, test, type Page } from "@playwright/test";

// A phone: a narrow screen, touch instead of a mouse. Touch events are sent through Chromium's own protocol, so
// the page sees real touch pointers (fingers), including two at once.
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

interface Finger {
  id: number;
  x: number;
  y: number;
}

async function fingers(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", points: Finger[]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  return {
    down: (...points: Finger[]) => send("touchStart", points),
    move: (...points: Finger[]) => send("touchMove", points),
    up: () => send("touchEnd", []),
  };
}

/** One finger goes down at `from`, slides to `to` in a few steps, and lifts. */
async function slide(page: Page, from: [number, number], to: [number, number], steps = 6) {
  const touch = await fingers(page);
  await touch.down({ id: 0, x: from[0], y: from[1] });
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await touch.move({
      id: 0,
      x: from[0] + (to[0] - from[0]) * t,
      y: from[1] + (to[1] - from[1]) * t,
    });
  }
  await touch.up();
}

async function openBoard(page: Page) {
  await page.goto("/board?devtools=off");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]");
  return canvas;
}

const viewportOf = async (page: Page) =>
  JSON.parse((await page.getByTestId("board-canvas").getAttribute("data-viewport")) ?? "{}") as {
    x: number;
    y: number;
    zoom: number;
  };

const elementsOf = async (page: Page) =>
  JSON.parse((await page.getByTestId("board-canvas").getAttribute("data-elements")) ?? "[]") as {
    type: string;
    x: number;
    y: number;
    width: number;
    height: number;
  }[];

test("one finger draws a shape", async ({ page }) => {
  await openBoard(page);
  await page.getByTestId("tool-rectangle").tap();
  await slide(page, [60, 200], [220, 320]);
  await expect.poll(async () => (await elementsOf(page)).length).toBe(1);
  const [shape] = await elementsOf(page);
  expect(shape.type).toBe("rectangle");
  expect(shape.width).toBeGreaterThan(100);
});

test("two fingers pinch to zoom and drag to pan", async ({ page }) => {
  await openBoard(page);
  const touch = await fingers(page);
  const before = await viewportOf(page);

  await touch.down({ id: 0, x: 150, y: 400 }, { id: 1, x: 250, y: 400 });
  for (let i = 1; i <= 6; i++) {
    const spread = (i / 6) * 60; // the fingers move apart
    await touch.move({ id: 0, x: 150 - spread, y: 400 }, { id: 1, x: 250 + spread, y: 400 });
  }
  await touch.up();
  const zoomed = await viewportOf(page);
  expect(zoomed.zoom).toBeGreaterThan(before.zoom * 1.5);

  // both fingers slide to the right: the board follows them
  await touch.down({ id: 0, x: 150, y: 400 }, { id: 1, x: 250, y: 400 });
  for (let i = 1; i <= 6; i++) {
    const shift = (i / 6) * 90;
    await touch.move({ id: 0, x: 150 + shift, y: 400 }, { id: 1, x: 250 + shift, y: 400 });
  }
  await touch.up();
  const panned = await viewportOf(page);
  expect(panned.x).toBeLessThan(zoomed.x - 20);
  expect(panned.zoom).toBeCloseTo(zoomed.zoom, 1);
});

test("one finger pans when the hand tool is picked", async ({ page }) => {
  await openBoard(page);
  await page.getByTestId("tool-hand").tap();
  const before = await viewportOf(page);
  await slide(page, [300, 400], [200, 400]);
  await expect.poll(async () => (await viewportOf(page)).x).toBeGreaterThan(before.x + 60);
  expect((await viewportOf(page)).zoom).toBe(before.zoom);
});

test("a second finger in the middle of a stroke makes it a gesture, so no stray shape is left", async ({
  page,
}) => {
  await openBoard(page);
  await page.getByTestId("tool-rectangle").tap();
  const touch = await fingers(page);
  await touch.down({ id: 0, x: 60, y: 200 });
  await touch.move({ id: 0, x: 140, y: 260 });
  await touch.down({ id: 0, x: 140, y: 260 }, { id: 1, x: 250, y: 300 });
  await touch.move({ id: 0, x: 120, y: 260 }, { id: 1, x: 270, y: 300 });
  await touch.up();
  await page.waitForTimeout(200);
  expect(await elementsOf(page)).toHaveLength(0);
});

test("a finger can take hold of a handle from a little way off", async ({ page }) => {
  await openBoard(page);
  await page.getByTestId("tool-rectangle").tap();
  await slide(page, [60, 200], [200, 300]);
  await expect.poll(async () => (await elementsOf(page)).length).toBe(1);
  const before = (await elementsOf(page))[0];

  await page.tap("body", { position: { x: 60, y: 250 } }); // tap its left edge: it is selected
  const canvas = page.getByTestId("board-canvas");
  await expect
    .poll(async () => (await canvas.getAttribute("data-handles")) ?? "{}")
    .toContain('"se"');
  const handles = JSON.parse((await canvas.getAttribute("data-handles")) ?? "{}") as Record<
    string,
    { x: number; y: number }
  >;
  const se = handles.se;

  await slide(page, [se.x + 12, se.y + 12], [se.x + 12 + 70, se.y + 12 + 50]); // starts 12 px off in both directions
  await expect
    .poll(async () => (await elementsOf(page))[0].width)
    .toBeGreaterThan(before.width + 40);
});

test("everything is on the screen, nothing covers anything, and the buttons are big enough for fingers", async ({
  page,
}) => {
  await openBoard(page);
  const ids = [
    "menu-button",
    "theme-toggle",
    "code-button",
    "branch-button",
    "interview-button",
    "share-button",
    "sign-in-link",
    "tool-hand",
    "tool-select",
    "tool-rectangle",
    "tool-diamond",
    "tool-ellipse",
    "tool-arrow",
    "tool-line",
    "tool-pen",
    "tool-text",
    "tool-note",
    "undo-button",
    "zoom-indicator",
    "help-button",
  ];
  const boxes: { id: string; x: number; y: number; width: number; height: number }[] = [];
  for (const id of ids) {
    const locator = page.getByTestId(id);
    await expect(locator, `${id} is missing`).toBeVisible();
    const box = (await locator.boundingBox())!;
    expect(box.x, `${id} is cut off on the left`).toBeGreaterThanOrEqual(0);
    expect(box.y, `${id} is cut off at the top`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `${id} is cut off on the right`).toBeLessThanOrEqual(390.5);
    expect(box.y + box.height, `${id} is cut off at the bottom`).toBeLessThanOrEqual(844.5);
    expect(box.height, `${id} is too small to press`).toBeGreaterThanOrEqual(36);
    expect(box.width, `${id} is too small to press`).toBeGreaterThanOrEqual(36);
    // the thing at the middle of the button is the button itself, not something lying on top of it
    const top = await page.evaluate(
      ([x, y]) =>
        document.elementFromPoint(x, y)?.closest("[data-testid]")?.getAttribute("data-testid") ??
        null,
      [box.x + box.width / 2, box.y + box.height / 2],
    );
    expect(top, `something covers ${id}`).toBe(id);
    boxes.push({ id, ...box });
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const apart =
        a.x + a.width <= b.x + 0.5 ||
        b.x + b.width <= a.x + 0.5 ||
        a.y + a.height <= b.y + 0.5 ||
        b.y + b.height <= a.y + 0.5;
      expect(apart, `${a.id} and ${b.id} overlap`).toBe(true);
    }
  }
});

test("a panel fits on the phone and leaves the buttons at the top free", async ({ page }) => {
  await openBoard(page);
  await page.getByTestId("interview-button").tap();
  await page.getByTestId("interview-start").tap();
  const panel = page.getByTestId("interview-panel");
  await expect(panel).toBeVisible();
  const box = (await panel.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390.5);
  const button = (await page.getByTestId("interview-button").boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(button.y + button.height);
});

test("the keyboard shortcuts open from the menu and fit the screen", async ({ page }) => {
  await openBoard(page);
  await page.getByTestId("menu-button").tap();
  await page.getByTestId("menu-shortcuts").tap();
  const dialog = page.getByTestId("shortcuts-dialog");
  await expect(dialog).toBeVisible();
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390.5);
  expect(box.y + box.height).toBeLessThanOrEqual(844.5);
});

import { expect, test, type Locator, type Page } from "@playwright/test";

interface Summary {
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  selected?: boolean;
}

const elements = async (canvas: Locator): Promise<Summary[]> =>
  JSON.parse((await canvas.getAttribute("data-elements")) ?? "[]") as Summary[];

/** The element whose left edge is at x (A is at 200, B at 500, C at 700). */
const at = (list: Summary[], x: number) => list.find((e) => Math.abs(e.x - x) < 1);

/**
 * The summaries once `ready` is true of them. The canvas publishes them a frame after the board changes, so
 * reading them straight after an action (or a switch of branch) can show the board as it was a moment ago.
 */
async function sceneWhere(canvas: Locator, ready: (list: Summary[]) => boolean) {
  await expect.poll(async () => ready(await elements(canvas))).toBe(true);
  return elements(canvas);
}

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 8 });
  await page.mouse.up();
}

async function drawRectangle(page: Page, from: [number, number], to: [number, number]) {
  await page.keyboard.press("2");
  await drag(page, from, to);
}

/** A board with two rectangles: A on the left and B on the right. */
async function startBoard(page: Page) {
  await page.goto("/board?devtools=off");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]");
  await drawRectangle(page, [200, 200], [380, 300]); // A
  await drawRectangle(page, [500, 200], [640, 300]); // B
  await expect(canvas).toHaveAttribute("data-element-count", "2");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  return canvas;
}

async function openMenu(page: Page) {
  await page.getByTestId("branch-button").click();
  await expect(page.getByTestId("branch-menu")).toBeVisible();
}

async function fork(page: Page, name: string) {
  await openMenu(page);
  await page.getByTestId("branch-new").click();
  await page.getByTestId("branch-name-input").fill(name);
  await page.getByTestId("branch-name-submit").click();
  await expect(page.getByTestId("branch-button")).toHaveAttribute("data-branch-name", name);
}

async function switchTo(page: Page, name: string) {
  await openMenu(page);
  await page.locator(`[data-testid="branch-item"][data-branch-name="${name}"]`).click();
  await expect(page.getByTestId("branch-button")).toHaveAttribute("data-branch-name", name);
}

/** Pixels of (about) this colour on a canvas. */
async function pixelsOfColor(canvas: Locator, hex: string): Promise<number> {
  return canvas.evaluate((el, wanted) => {
    const c = el as HTMLCanvasElement;
    const data = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(wanted.slice(i, i + 2), 16));
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (
        Math.abs(data[i] - r) < 24 &&
        Math.abs(data[i + 1] - g) < 24 &&
        Math.abs(data[i + 2] - b) < 24
      )
        count++;
    }
    return count;
  }, hex);
}

/** On the branch: move B down, delete A, draw C. */
async function editBranch(page: Page, canvas: Locator) {
  await drag(page, [500, 250], [500, 400]); // B (its left edge) moves down 150
  await page.mouse.click(200, 250); // A (its left edge): select
  await page.keyboard.press("Delete");
  await drawRectangle(page, [700, 450], [800, 520]); // C
  // B is lower, A is gone, C is new
  await sceneWhere(
    canvas,
    (list) =>
      list.length === 2 && !at(list, 200) && !!at(list, 700) && (at(list, 500)?.y ?? 0) > 300,
  );
}

test("a branch keeps its own work, and the main board is not touched", async ({ page }) => {
  const canvas = await startBoard(page);
  const [a, b] = await elements(canvas);

  await fork(page, "try a layout");
  await expect(canvas).toHaveAttribute("data-element-count", "2"); // a copy of the board
  await editBranch(page, canvas);

  await switchTo(page, "main");
  const onMain = await sceneWhere(canvas, (list) => !!at(list, a.x)); // A is back: this is the main board
  expect(onMain).toHaveLength(2);
  expect(onMain.map((e) => [e.x, e.y])).toEqual([
    [a.x, a.y],
    [b.x, b.y],
  ]);

  await switchTo(page, "try a layout");
  const onBranch = await sceneWhere(canvas, (list) => !at(list, a.x)); // A is gone: this is the branch
  expect(onBranch).toHaveLength(2);
});

test("the open branch is remembered when the page is opened again", async ({ page }) => {
  const canvas = await startBoard(page);
  await fork(page, "reload me");
  await drawRectangle(page, [700, 450], [800, 520]);
  await expect(canvas).toHaveAttribute("data-element-count", "3");
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await page.reload();
  await expect(page.getByTestId("branch-button")).toHaveAttribute("data-branch-name", "reload me");
  await expect(page.getByTestId("board-canvas")).toHaveAttribute("data-element-count", "3");
  await switchTo(page, "main");
  await expect(page.getByTestId("board-canvas")).toHaveAttribute("data-element-count", "2");
});

test("branch names are checked, and the main board can not be deleted", async ({ page }) => {
  await startBoard(page);
  await openMenu(page);
  await page.getByTestId("branch-new").click();
  await page.getByTestId("branch-name-input").fill("   ");
  await page.getByTestId("branch-name-submit").click();
  await expect(page.getByTestId("branch-name-error")).toBeVisible();
  await page.getByTestId("branch-name-input").fill("MAIN");
  await page.getByTestId("branch-name-submit").click();
  await expect(page.getByTestId("branch-name-error")).toContainText("already a branch");
  await page.keyboard.press("Escape");

  await openMenu(page);
  await expect(page.getByTestId("branch-delete")).toBeDisabled(); // this is the main board
  await expect(page.getByTestId("branch-merge")).toBeDisabled(); // and it has no parent
});

test("compare shows what was added (green), removed (red) and changed (yellow) next to each other", async ({
  page,
}) => {
  const canvas = await startBoard(page);
  await fork(page, "try a layout");
  await editBranch(page, canvas);

  await openMenu(page);
  await page.getByTestId("branch-compare").click();
  const dialog = page.getByTestId("compare-dialog");
  await expect(dialog).toBeVisible();
  // the parent on the left, this branch on the right
  await expect(page.getByTestId("compare-left-select")).toHaveValue(/.+/);
  await expect(page.getByTestId("compare-summary")).toHaveAttribute("data-added", "1");
  await expect(page.getByTestId("compare-summary")).toHaveAttribute("data-removed", "1");
  await expect(page.getByTestId("compare-summary")).toHaveAttribute("data-changed", "1");
  await expect(page.getByTestId("compare-change")).toHaveCount(3);

  const left = page.getByTestId("compare-left");
  const right = page.getByTestId("compare-right");
  await expect.poll(() => pixelsOfColor(left, "#e03131")).toBeGreaterThan(50); // removed: red, left only
  await expect.poll(() => pixelsOfColor(left, "#f59f00")).toBeGreaterThan(50); // changed: yellow on both
  await expect.poll(() => pixelsOfColor(right, "#f59f00")).toBeGreaterThan(50);
  await expect.poll(() => pixelsOfColor(right, "#2f9e44")).toBeGreaterThan(50); // added: green, right only
  expect(await pixelsOfColor(left, "#2f9e44")).toBeLessThan(20);
  expect(await pixelsOfColor(right, "#e03131")).toBeLessThan(20);

  // two copies of the same board have nothing to show
  await page.getByTestId("compare-right-select").selectOption({ label: "main" });
  await expect(page.getByTestId("compare-summary")).toHaveAttribute("data-added", "0");
  await expect(page.getByTestId("compare-same")).toBeVisible();
});

test("merging a branch back: what only the branch changed comes in, and a conflict asks which to keep", async ({
  page,
}) => {
  const canvas = await startBoard(page);
  const [, b] = await elements(canvas);
  await fork(page, "try a layout");
  await editBranch(page, canvas);
  const branchB = at(await elements(canvas), b.x)!; // B, moved down on the branch

  // meanwhile on main: B is moved somewhere else too (a conflict), and nothing else
  await switchTo(page, "main");
  await sceneWhere(canvas, (list) => !!at(list, 200)); // the main board is on screen
  await drag(page, [500, 250], [500, 130]);
  const mainB = at(await sceneWhere(canvas, (list) => (at(list, b.x)?.y ?? b.y) < b.y - 50), b.x)!;
  expect(mainB.y).not.toBeCloseTo(branchB.y, 0);

  await switchTo(page, "try a layout");
  await openMenu(page);
  await page.getByTestId("branch-merge").click();
  const dialog = page.getByTestId("merge-dialog");
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("merge-summary")).toHaveAttribute("data-added", "1"); // C
  await expect(page.getByTestId("merge-summary")).toHaveAttribute("data-removed", "1"); // A
  await expect(page.getByTestId("conflict-row")).toHaveCount(1); // B was changed on both sides
  await expect(page.getByTestId("merge-confirm")).toBeDisabled(); // a choice is needed first
  await expect(page.getByTestId("merge-unresolved")).toBeVisible();

  await page.getByTestId("conflict-theirs").check(); // keep the branch's version
  await expect(page.getByTestId("merge-confirm")).toBeEnabled();
  await page.getByTestId("merge-confirm").click();

  // now on main, with the branch's work in it
  await expect(page.getByTestId("branch-button")).toHaveAttribute("data-branch-name", "main");
  // A is gone, B is where the branch had it, and C came in
  await sceneWhere(
    canvas,
    (list) =>
      list.length === 2 &&
      !at(list, 200) &&
      !!at(list, 700) &&
      Math.abs((at(list, b.x)?.y ?? 0) - branchB.y) < 1,
  );
});

test("a conflict can also be settled by keeping the main board's version", async ({ page }) => {
  const canvas = await startBoard(page);
  const [, b] = await elements(canvas);
  await fork(page, "other idea");
  await drag(page, [500, 250], [500, 400]); // B moves down on the branch
  await switchTo(page, "main");
  await sceneWhere(canvas, (list) => (at(list, b.x)?.y ?? 0) < 250); // the main board, with B where it was
  await drag(page, [500, 250], [500, 130]); // and up on main
  const mainB = at(await sceneWhere(canvas, (list) => (at(list, b.x)?.y ?? b.y) < b.y - 50), b.x)!;
  await switchTo(page, "other idea");
  await openMenu(page);
  await page.getByTestId("branch-merge").click();
  await page.getByTestId("conflict-mine").check();
  await page.getByTestId("merge-confirm").click();
  await expect(page.getByTestId("branch-button")).toHaveAttribute("data-branch-name", "main");
  await expect.poll(async () => at(await elements(canvas), b.x)?.y).toBeCloseTo(mainB.y, 0);
});

test("a merge with nothing in conflict needs no choices", async ({ page }) => {
  const canvas = await startBoard(page);
  await fork(page, "extra");
  await drawRectangle(page, [700, 450], [800, 520]);
  await openMenu(page);
  await page.getByTestId("branch-merge").click();
  await expect(page.getByTestId("conflict-row")).toHaveCount(0);
  await expect(page.getByTestId("merge-confirm")).toBeEnabled();
  await page.getByTestId("merge-confirm").click();
  await expect(page.getByTestId("branch-button")).toHaveAttribute("data-branch-name", "main");
  await expect(canvas).toHaveAttribute("data-element-count", "3");
  // the merge saved a snapshot of main as it was before
  await openMenu(page);
  await page.getByTestId("branch-snapshots").click();
  await expect(
    page.locator('[data-testid="snapshot-row"][data-name="Before merging extra"]'),
  ).toBeVisible();
});

test("snapshots are named copies of the board that can be restored (and the restore can be undone)", async ({
  page,
}) => {
  const canvas = await startBoard(page);
  await openMenu(page);
  await page.getByTestId("branch-snapshots").click();
  await page.getByTestId("snapshot-name-input").fill("v1 - first idea");
  await page.getByTestId("snapshot-save").click();
  await expect(
    page.locator('[data-testid="snapshot-row"][data-name="v1 - first idea"]'),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  await drawRectangle(page, [700, 450], [800, 520]);
  await expect(canvas).toHaveAttribute("data-element-count", "3");

  await openMenu(page);
  await page.getByTestId("branch-snapshots").click();
  await page
    .locator('[data-testid="snapshot-row"][data-name="v1 - first idea"]')
    .getByTestId("snapshot-restore")
    .click();
  await page.getByTestId("snapshot-restore-confirm").click();
  await expect(canvas).toHaveAttribute("data-element-count", "2");

  await page.keyboard.press("Control+z"); // the restore is one step
  await expect(canvas).toHaveAttribute("data-element-count", "3");

  // and a snapshot can be deleted
  await openMenu(page);
  await page.getByTestId("branch-snapshots").click();
  await page
    .locator('[data-testid="snapshot-row"][data-name="v1 - first idea"]')
    .getByTestId("snapshot-delete")
    .click();
  await expect(page.getByTestId("snapshot-row")).toHaveCount(0);
});

test("a branch can be renamed and deleted (asking first), and the main board is shown again", async ({
  page,
}) => {
  const canvas = await startBoard(page);
  await fork(page, "temp");
  await drawRectangle(page, [700, 450], [800, 520]);
  await expect(canvas).toHaveAttribute("data-element-count", "3");

  await openMenu(page);
  await page.getByTestId("branch-rename").click();
  await page.getByTestId("branch-name-input").fill("renamed");
  await page.getByTestId("branch-name-submit").click();
  await expect(page.getByTestId("branch-button")).toHaveAttribute("data-branch-name", "renamed");

  await openMenu(page);
  await page.getByTestId("branch-delete").click();
  await expect(page.getByTestId("delete-branch-dialog")).toContainText("renamed");
  await page.getByTestId("delete-branch-cancel").click();
  await expect(page.getByTestId("branch-button")).toHaveAttribute("data-branch-name", "renamed");

  await openMenu(page);
  await page.getByTestId("branch-delete").click();
  await page.getByTestId("delete-branch-confirm").click();
  await expect(page.getByTestId("branch-button")).toHaveAttribute("data-branch-name", "main");
  await expect(canvas).toHaveAttribute("data-element-count", "2");
  await openMenu(page);
  await expect(page.getByTestId("branch-item")).toHaveCount(1);
});

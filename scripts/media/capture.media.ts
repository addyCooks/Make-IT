import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { createUser, signInAs } from "../../e2e/support/accounts";

// Takes the still pictures that scripts/media/make_gifs.py joins into the short animations of the landing page.
// The pictures are numbered frames in scripts/media/.frames/<name>/ (not committed).

const FRAMES = join(__dirname, ".frames");
const SIZE = { width: 1280, height: 720 };

test.use({ viewport: SIZE, deviceScaleFactor: 1 });

function frames(name: string) {
  const folder = join(FRAMES, name);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  let count = 0;
  return async (page: Page) => {
    // the development server's round badge (not in the real app) is hidden, then the last redraw settles
    await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
    await page.waitForTimeout(350);
    count += 1;
    await page.screenshot({ path: join(folder, `${String(count).padStart(2, "0")}.png`) });
  };
}

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 8 });
  await page.mouse.up();
}

/** A rectangle (width x height, top-left at x, y) with the lines written inside it. */
async function drawBox(
  page: Page,
  x: number,
  y: number,
  lines: string[],
  size: [number, number] = [260, 150],
) {
  await page.keyboard.press("2");
  await drag(page, [x, y], [x + size[0], y + size[1]]);
  await page.keyboard.press("8");
  await page.mouse.click(x + 15, y + 10);
  for (const [index, line] of lines.entries()) {
    if (index > 0) await page.keyboard.press("Enter");
    await page.keyboard.type(line);
  }
  await page.keyboard.press("Escape");
}

/** An arrow from one point to another (start and end inside two boxes, below their words). */
async function drawArrow(page: Page, from: [number, number], to: [number, number]) {
  await page.keyboard.press("5");
  await drag(page, from, to);
}

async function openBoard(page: Page) {
  await page.goto("/board?devtools=off");
  await expect(page.getByTestId("board-canvas")).toHaveAttribute("data-elements", "[]");
}

test("interview", async ({ browser }) => {
  const user = await createUser("Alex");
  const context = await browser.newContext({ viewport: SIZE });
  await signInAs(context, user);
  const page = await context.newPage();
  const shot = frames("interview");

  await openBoard(page);
  await page.getByTestId("interview-button").click();
  await page.getByTestId("interview-topic-whatsapp").check();
  await page.getByTestId("interview-minutes-45").check();
  await shot(page); // 1: choose a topic
  await page.getByTestId("interview-start").click();
  await expect(page.getByTestId("interview-panel")).toBeVisible();

  await drawBox(page, 60, 200, ["Phone app"], [220, 120]);
  await drawBox(page, 360, 200, ["Chat server", "websockets"], [220, 120]);
  await drawArrow(page, [200, 300], [440, 300]);
  await shot(page); // 2: the drawing, with the clock running

  const before = await page.getByTestId("interview-message").count();
  await page.getByTestId("interview-ask").click();
  await expect(page.getByTestId("interview-message")).toHaveCount(before + 1);
  await shot(page); // 3: the interviewer asks about what is on the board

  await page
    .getByTestId("interview-reply-input")
    .fill(
      "A second server behind a load balancer, and the phone keeps messages until they are sent.",
    );
  await page.getByTestId("interview-reply-send").click();
  await shot(page); // 4: the answer

  await page.getByTestId("interview-finish").click();
  await page.getByTestId("interview-finish-confirm").click();
  await expect(page.getByTestId("interview-score")).toBeVisible();
  await shot(page); // 5: the score
  await context.close();
});

test("code", async ({ page }) => {
  const shot = frames("code");
  await openBoard(page);
  await drawBox(page, 60, 150, ["users", "id: uuid pk", "email: text unique", "name: text"]);
  await drawBox(page, 400, 150, ["orders", "id: uuid pk", "total: int"]);
  await drawArrow(page, [600, 280], [260, 280]); // from orders to users (many to one), below the words
  await page.mouse.click(700, 600);
  await shot(page); // 1: an ER diagram

  await page.getByTestId("code-button").click();
  await expect(page.getByTestId("code-output")).toContainText("CREATE TABLE users");
  await shot(page); // 2: the SQL

  await page.getByTestId("code-tab-prisma").click();
  await expect(page.getByTestId("code-output")).toContainText("model");
  await shot(page); // 3: the Prisma schema
});

test("branches", async ({ page }) => {
  const shot = frames("branches");
  await openBoard(page);
  await drawBox(page, 80, 160, ["Monolith"], [240, 130]);
  await drawBox(page, 460, 160, ["Database"], [240, 130]);
  await drawArrow(page, [320, 240], [460, 240]);
  await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await shot(page); // 1: the main board

  await page.getByTestId("branch-button").click();
  await page.getByTestId("branch-new").click();
  await page.getByTestId("branch-name-input").fill("split into services");
  await shot(page); // 2: a new branch is named
  await page.getByTestId("branch-name-submit").click();
  await expect(page.getByTestId("branch-button")).toHaveAttribute(
    "data-branch-name",
    "split into services",
  );

  await drawBox(page, 80, 420, ["Auth service"], [240, 120]);
  await drawBox(page, 460, 420, ["Chat service"], [240, 120]);
  await shot(page); // 3: more work on the branch

  await page.getByTestId("branch-button").click();
  await page.getByTestId("branch-compare").click();
  await expect(page.getByTestId("compare-dialog")).toBeVisible();
  await shot(page); // 4: what changed

  await page.keyboard.press("Escape");
  await page.getByTestId("branch-button").click();
  await page.getByTestId("branch-merge").click();
  await expect(page.getByTestId("merge-dialog")).toBeVisible();
  await shot(page); // 5: merging it back
});

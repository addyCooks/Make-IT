import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test";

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

/** One person: their own browser (separate storage, like another computer) showing the board. */
interface Person {
  context: BrowserContext;
  page: Page;
  canvas: Locator;
  errors: string[];
}

async function newPerson(browser: Browser, url: string): Promise<Person> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto(url);
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-element-count", /\d+/);
  return { context, page, canvas, errors };
}

async function drawRectangle(person: Person, from: [number, number], to: [number, number]) {
  await person.page.keyboard.press("2");
  await person.page.mouse.move(...from);
  await person.page.mouse.down();
  await person.page.mouse.move(...to, { steps: 6 });
  await person.page.mouse.up();
}

/** The first person starts a room from their board; the second opens the link in their own browser. */
async function twoPeopleInARoom(browser: Browser) {
  const ada = await newPerson(browser, "/board?devtools=off");
  await drawRectangle(ada, [200, 200], [380, 300]);
  await expect(ada.canvas).toHaveAttribute("data-element-count", "1");
  await ada.page.getByTestId("share-button").click();
  await expect(ada.page).toHaveURL(/\?.*room=/);
  await expect(ada.page.getByTestId("connection-status")).toHaveAttribute(
    "data-status",
    "connected",
  );
  const link = ada.page.url() + (ada.page.url().includes("devtools") ? "" : "&devtools=off");
  const grace = await newPerson(browser, link);
  await expect(grace.page.getByTestId("connection-status")).toHaveAttribute(
    "data-status",
    "connected",
  );
  await expect(grace.canvas).toHaveAttribute("data-element-count", "1");
  return { ada, grace };
}

test("sharing starts a room, and a shape drawn by one person shows up for the other", async ({
  browser,
}) => {
  const { ada, grace } = await twoPeopleInARoom(browser);

  await drawRectangle(ada, [500, 200], [640, 300]);
  await expect(grace.canvas).toHaveAttribute("data-element-count", "2");

  await drawRectangle(grace, [500, 400], [640, 480]);
  await expect(ada.canvas).toHaveAttribute("data-element-count", "3");
  await expect(grace.canvas).toHaveAttribute("data-element-count", "3");

  expect(ada.errors).toEqual([]);
  expect(grace.errors).toEqual([]);
});

test("two people moving the same shape at the same time do not break anything", async ({
  browser,
}) => {
  const { ada, grace } = await twoPeopleInARoom(browser);

  // both press on the left edge of the one shape and drag it somewhere different, together
  const drag = async (person: Person, to: [number, number]) => {
    await person.page.mouse.move(200, 250);
    await person.page.mouse.down();
    await person.page.mouse.move(...to, { steps: 12 });
    await person.page.mouse.up();
  };
  await Promise.all([drag(ada, [600, 500]), drag(grace, [100, 120])]);

  // they settle on the same single shape, in the same place
  await expect
    .poll(async () => {
      const [a, g] = [await elements(ada.canvas), await elements(grace.canvas)];
      return a.length === 1 && g.length === 1 && a[0].x === g[0].x && a[0].y === g[0].y;
    })
    .toBe(true);
  expect(ada.errors).toEqual([]);
  expect(grace.errors).toEqual([]);

  // and the board keeps working: one more change is seen by both
  await drawRectangle(ada, [700, 200], [820, 280]);
  await expect(grace.canvas).toHaveAttribute("data-element-count", "2");
});

test("each person undoes only their own steps", async ({ browser }) => {
  const { ada, grace } = await twoPeopleInARoom(browser);
  // what was on the board when the room started is nobody's step to undo
  await expect(ada.page.getByTestId("undo-button")).toBeDisabled();

  await drawRectangle(ada, [500, 200], [640, 300]);
  await drawRectangle(grace, [500, 400], [640, 480]);
  await expect(ada.canvas).toHaveAttribute("data-element-count", "3");
  await expect(grace.canvas).toHaveAttribute("data-element-count", "3");

  await ada.page.getByTestId("undo-button").click(); // takes back ada's rectangle, not grace's
  await expect(ada.canvas).toHaveAttribute("data-element-count", "2");
  await expect(grace.canvas).toHaveAttribute("data-element-count", "2");
  const left = await elements(grace.canvas);
  expect(left.some((element) => element.selected)).toBe(true); // the one grace drew is still there

  await expect(ada.page.getByTestId("undo-button")).toBeDisabled(); // nothing of ada's is left
  await expect(grace.page.getByTestId("undo-button")).toBeEnabled(); // grace can still undo hers
});

test("you see who is there and where their mouse is", async ({ browser }) => {
  const { ada, grace } = await twoPeopleInARoom(browser);

  await expect(ada.page.getByTestId("collab-person")).toHaveCount(2);
  await expect(grace.page.getByTestId("collab-person")).toHaveCount(2);

  await ada.page.mouse.move(640, 360);
  await ada.page.mouse.move(700, 400);
  const cursor = grace.page.getByTestId("remote-cursor");
  await expect(cursor).toHaveCount(1);
  const name = await ada.page.getByTestId("collab-you").getAttribute("data-name");
  await expect(cursor).toHaveAttribute("data-name", name!);

  // the cursor is at the same place on the board, wherever grace's view of it is: her view fits
  // what was shared, so the screen position follows from her own zoom and position
  const view = JSON.parse((await grace.canvas.getAttribute("data-viewport"))!) as {
    x: number;
    y: number;
    zoom: number;
  };
  const adaView = JSON.parse((await ada.canvas.getAttribute("data-viewport"))!) as typeof view;
  const sceneX = 700 / adaView.zoom + adaView.x;
  const sceneY = 400 / adaView.zoom + adaView.y;
  const box = await cursor.boundingBox();
  expect(Math.abs(box!.x - (sceneX - view.x) * view.zoom)).toBeLessThan(6);
  expect(Math.abs(box!.y - (sceneY - view.y) * view.zoom)).toBeLessThan(6);

  await ada.context.close();
  await expect(grace.page.getByTestId("collab-person")).toHaveCount(1);
  await expect(grace.page.getByTestId("remote-cursor")).toHaveCount(0);
});

test("work continues offline and is shared when the connection is back", async ({ browser }) => {
  const { ada, grace } = await twoPeopleInARoom(browser);

  await ada.context.setOffline(true);
  await expect(ada.page.getByTestId("connection-status")).toHaveAttribute("data-status", "offline");
  await drawRectangle(ada, [500, 200], [640, 300]);
  await expect(ada.canvas).toHaveAttribute("data-element-count", "2");
  await ada.page.waitForTimeout(400);
  await expect(grace.canvas).toHaveAttribute("data-element-count", "1"); // not yet

  await ada.context.setOffline(false);
  await expect(ada.page.getByTestId("connection-status")).toHaveAttribute(
    "data-status",
    "connected",
  );
  await expect(grace.canvas).toHaveAttribute("data-element-count", "2");
});

test("reloading the page keeps the room and the drawing", async ({ browser }) => {
  const { ada } = await twoPeopleInARoom(browser);
  await ada.page.reload();
  await expect(ada.page).toHaveURL(/room=/);
  await expect(ada.canvas).toHaveAttribute("data-element-count", "1");
  await expect(ada.page.getByTestId("connection-status")).toHaveAttribute(
    "data-status",
    "connected",
  );
});

test("a board that is only yours stays yours: the room does not overwrite it", async ({
  browser,
}) => {
  const ada = await newPerson(browser, "/board?devtools=off");
  await drawRectangle(ada, [200, 200], [380, 300]);
  await expect(ada.canvas).toHaveAttribute("data-element-count", "1");
  await expect(ada.page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");

  await ada.page.getByTestId("share-button").click();
  await expect(ada.page.getByTestId("connection-status")).toBeVisible();
  await drawRectangle(ada, [500, 200], [640, 300]); // drawn in the room
  await expect(ada.canvas).toHaveAttribute("data-element-count", "2");
  await ada.page.waitForTimeout(1000); // longer than the autosave delay

  // the plain board, opened again, still has only the first shape
  await ada.page.goto("/board?devtools=off");
  await expect(ada.canvas).toHaveAttribute("data-element-count", "1");
});

test("you can change your name, and the others see the new one", async ({ browser }) => {
  const { ada, grace } = await twoPeopleInARoom(browser);
  await ada.page.getByTestId("collab-you").click();
  await ada.page.getByTestId("collab-name-input").fill("Ada Lovelace");
  await ada.page.keyboard.press("Enter");
  await expect(ada.page.getByTestId("collab-you")).toHaveAttribute("data-name", "Ada Lovelace");
  await expect(
    grace.page.getByTestId("collab-person").and(grace.page.locator("[data-name]")),
  ).toHaveAttribute("data-name", "Ada Lovelace");
});

test("leaving a room brings back the board that is only yours", async ({ browser }) => {
  const { ada, grace } = await twoPeopleInARoom(browser);
  await grace.page.getByTestId("leave-room").click();
  await expect(grace.page).not.toHaveURL(/room=/);
  await expect(grace.canvas).toHaveAttribute("data-element-count", "0"); // grace never drew alone
  await expect(grace.page.getByTestId("connection-status")).toHaveCount(0);
  await expect(ada.page.getByTestId("collab-person")).toHaveCount(1); // ada is on her own in the room
});

import { expect, test, type Browser, type Page } from "@playwright/test";
import * as Y from "yjs";
import WebSocket from "ws";
import { WebsocketProvider } from "y-websocket";
import {
  FAKE_SUPABASE,
  SYNC,
  boardIdOf,
  createUser,
  savedState,
  signInAs,
  type TestUser,
} from "./support/accounts";

/** A person's own browser, signed in (or not), on a page. */
async function open(browser: Browser, url: string, user: TestUser | null = null) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  if (user) await signInAs(context, user);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url);
  return { context, page, errors };
}

async function drawRectangle(page: Page, from: [number, number], to: [number, number]) {
  await page.keyboard.press("2");
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 6 });
  await page.mouse.up();
}

/** Makes a board as this person and opens it. */
async function newBoard(browser: Browser, owner: TestUser) {
  const session = await open(browser, "/boards", owner);
  await session.page.getByTestId("new-board").click();
  await expect(session.page).toHaveURL(/\/boards\/[0-9a-f-]{36}/);
  const canvas = session.page.getByTestId("board-canvas");
  await expect(session.page.getByTestId("connection-status")).toHaveAttribute(
    "data-status",
    "connected",
  );
  return { ...session, canvas, boardId: boardIdOf(session.page) };
}

/** The owner makes an invite link with a role; gives the link. */
async function inviteLink(page: Page, role: "viewer" | "editor"): Promise<string> {
  await page.getByTestId("share-board").click();
  await page.getByTestId("invite-role").selectOption(role);
  await page.getByTestId("create-invite").click();
  const link = await page.getByTestId("invite-link").inputValue();
  expect(link).toMatch(/\/join\/[A-Za-z0-9_-]{43}$/);
  await page.getByTestId("close-share").click();
  return link;
}

test.describe("signing in", () => {
  test("the dashboard asks for a sign-in, and the personal board works without one", async ({
    browser,
  }) => {
    const visitor = await open(browser, "/boards");
    await expect(visitor.page.getByTestId("sign-in-panel")).toBeVisible();
    await expect(visitor.page.getByTestId("sign-in-github")).toBeVisible();
    await expect(visitor.page.getByTestId("sign-in-google")).toBeVisible();

    await visitor.page.goto("/board?devtools=off");
    const canvas = visitor.page.getByTestId("board-canvas");
    await expect(canvas).toHaveAttribute("data-element-count", "0");
    await drawRectangle(visitor.page, [200, 200], [380, 300]);
    await expect(canvas).toHaveAttribute("data-element-count", "1");
    await expect(visitor.page.getByTestId("sign-in-link")).toBeVisible();
    await expect(visitor.page.getByTestId("save-to-boards")).toHaveCount(0); // that needs an account
  });

  test("signing in with GitHub brings the person back to the dashboard", async ({ browser }) => {
    const visitor = await open(browser, "/boards");
    await visitor.page.getByTestId("sign-in-github").click();
    // the pretend provider asks who is signing in
    await expect(visitor.page).toHaveURL(new RegExp(`${FAKE_SUPABASE}/auth/v1/authorize`));
    await visitor.page.getByTestId("provider-name").fill("Ada Lovelace");
    await visitor.page.getByTestId("provider-continue").click();
    await expect(visitor.page).toHaveURL(/\/boards$/);
    await expect(visitor.page.getByTestId("signed-in-as")).toHaveText("Ada Lovelace");
    await expect(visitor.page.getByTestId("no-boards")).toBeVisible();

    await visitor.page.getByTestId("sign-out").click();
    await expect(visitor.page.getByTestId("sign-in-panel")).toBeVisible();
  });
});

test.describe("the dashboard", () => {
  test("makes, renames and deletes boards (asking before it deletes)", async ({ browser }) => {
    const ada = await createUser("Ada");
    const { page } = await open(browser, "/boards", ada);
    await expect(page.getByTestId("no-boards")).toBeVisible();

    await page.getByTestId("new-board").click();
    await expect(page).toHaveURL(/\/boards\/[0-9a-f-]{36}/);
    await page.getByTestId("back-to-boards").click();
    await expect(page).toHaveURL(/\/boards$/);
    const card = page.getByTestId("board-card");
    await expect(card).toHaveCount(1);
    await expect(card.getByTestId("board-role")).toHaveText("Owner");
    await expect(card.getByTestId("board-edited")).toContainText("Edited");
    await expect(card).toHaveAttribute("data-board-name", "Untitled board");

    await card.getByTestId("board-rename").click();
    await card.getByTestId("board-name-input").fill("Plan for the launch");
    await page.keyboard.press("Enter");
    await expect(card).toHaveAttribute("data-board-name", "Plan for the launch");
    await page.reload();
    await expect(page.getByTestId("board-card")).toHaveAttribute(
      "data-board-name",
      "Plan for the launch",
    );

    // deleting asks first, and Cancel keeps the board
    await page.getByTestId("board-delete").click();
    await expect(page.getByTestId("confirm-delete")).toContainText("Plan for the launch");
    await page.getByTestId("confirm-delete-cancel").click();
    await expect(page.getByTestId("board-card")).toHaveCount(1);
    await page.getByTestId("board-delete").click();
    await page.getByTestId("confirm-delete-yes").click();
    await expect(page.getByTestId("board-card")).toHaveCount(0);
    await expect(page.getByTestId("no-boards")).toBeVisible();
  });

  test("shows only your own boards", async ({ browser }) => {
    const [ada, grace] = [await createUser("Ada"), await createUser("Grace")];
    const adas = await open(browser, "/boards", ada);
    await adas.page.getByTestId("new-board").click();
    await expect(adas.page).toHaveURL(/\/boards\/[0-9a-f-]{36}/);
    const graces = await open(browser, "/boards", grace);
    await expect(graces.page.getByTestId("no-boards")).toBeVisible();
  });

  test("a board of somebody else can not be opened without an invite", async ({ browser }) => {
    const [ada, eve] = [await createUser("Ada"), await createUser("Eve")];
    const owner = await newBoard(browser, ada);
    const stranger = await open(browser, `/boards/${owner.boardId}`, eve);
    await expect(stranger.page.getByTestId("board-unavailable")).toBeVisible();
  });
});

test.describe("saving", () => {
  test("what is drawn on a saved board is saved, and is there when the page is opened again", async ({
    browser,
  }) => {
    const ada = await createUser("Ada");
    const owner = await newBoard(browser, ada);
    await drawRectangle(owner.page, [200, 200], [380, 300]);
    await expect(owner.canvas).toHaveAttribute("data-element-count", "1");
    await expect
      .poll(async () => (await savedState(owner.boardId)).bytes, { timeout: 15_000 })
      .toBeGreaterThan(0);

    // a new browser (nothing kept on this computer) gets it from the saved copy
    const again = await open(browser, `/boards/${owner.boardId}`, ada);
    await expect(again.page.getByTestId("board-canvas")).toHaveAttribute("data-element-count", "1");
  });

  test("the dashboard shows a small picture of each board that has something drawn on it", async ({
    browser,
  }) => {
    const ada = await createUser("Ada");
    const owner = await newBoard(browser, ada);
    // nothing drawn yet: no picture
    await owner.page.getByTestId("back-to-boards").click();
    await expect(owner.page.getByTestId("board-card")).toContainText("Nothing drawn yet");
    await owner.page.getByTestId("board-open").click();
    await expect(owner.page).toHaveURL(/\/boards\/[0-9a-f-]{36}/);
    // the board must be ready for the keys (on a busy computer the page takes a moment to come back)
    await expect(owner.page.locator('[data-testid="connection-status"]:visible')).toHaveAttribute(
      "data-status",
      "connected",
    );

    await drawRectangle(owner.page, [200, 200], [380, 300]);
    await expect(owner.page.locator('[data-testid="board-canvas"]:visible')).toHaveAttribute(
      "data-element-count",
      "1",
    );
    await owner.page.waitForTimeout(2500); // a moment after the last change the picture is made and saved
    await owner.page.getByTestId("back-to-boards").click();
    const picture = owner.page.getByTestId("board-card").getByRole("img");
    await expect(picture).toBeVisible();
    expect(await picture.getAttribute("style")).toContain("data:image/jpeg;base64,");
  });

  test("the board on a personal page can be saved to the account", async ({ browser }) => {
    const ada = await createUser("Ada");
    const personal = await open(browser, "/board?devtools=off", ada);
    const canvas = personal.page.getByTestId("board-canvas");
    await expect(canvas).toHaveAttribute("data-element-count", "0");
    await drawRectangle(personal.page, [200, 200], [380, 300]);
    await expect(canvas).toHaveAttribute("data-element-count", "1");

    await personal.page.getByTestId("save-to-boards").click();
    await expect(personal.page).toHaveURL(/\/boards\/[0-9a-f-]{36}/);
    // the page that was left is kept hidden by Next for a moment: look at the one that is shown
    await expect(personal.page.locator('[data-testid="board-canvas"]:visible')).toHaveAttribute(
      "data-element-count",
      "1",
    );
    const boardId = boardIdOf(personal.page);
    await expect
      .poll(async () => (await savedState(boardId)).bytes, { timeout: 15_000 })
      .toBeGreaterThan(0);
    await expect(personal.page.getByTestId("my-role")).toHaveAttribute("data-role", "owner");

    // the board that was only on this computer is still there, untouched by the saved one
    await personal.page.goto("/board?devtools=off");
    await expect(personal.page.getByTestId("board-canvas")).toHaveAttribute(
      "data-element-count",
      "1",
    );
  });
});

test.describe("roles", () => {
  test("an invite with the view-only role lets somebody look but not draw", async ({ browser }) => {
    const [ada, grace] = [await createUser("Ada"), await createUser("Grace")];
    const owner = await newBoard(browser, ada);
    await drawRectangle(owner.page, [200, 200], [380, 300]);
    await expect(owner.canvas).toHaveAttribute("data-element-count", "1");
    const link = await inviteLink(owner.page, "viewer");

    const viewer = await open(browser, link, grace);
    await expect(viewer.page).toHaveURL(/\/boards\/[0-9a-f-]{36}/);
    const canvas = viewer.page.getByTestId("board-canvas");
    await expect(viewer.page.getByTestId("my-role")).toHaveAttribute("data-role", "viewer");
    await expect(viewer.page.getByTestId("my-role")).toHaveText("View only");
    await expect(canvas).toHaveAttribute("data-element-count", "1"); // can see what is drawn

    // nothing to draw with
    await expect(viewer.page.getByTestId("tool-rectangle")).toHaveCount(0);
    await expect(viewer.page.getByTestId("tool-hand")).toBeVisible();
    await expect(viewer.page.getByTestId("tool-select")).toBeVisible();

    // trying anyway (the keys, the mouse) changes nothing, here or for the owner
    await drawRectangle(viewer.page, [500, 400], [640, 480]);
    await viewer.page.keyboard.press("Control+a");
    await viewer.page.keyboard.press("Delete");
    await viewer.page.waitForTimeout(700);
    await expect(canvas).toHaveAttribute("data-element-count", "1");
    await expect(owner.canvas).toHaveAttribute("data-element-count", "1");

    // and still follows the owner
    await drawRectangle(owner.page, [500, 200], [640, 300]);
    await expect(canvas).toHaveAttribute("data-element-count", "2");
    expect(viewer.errors).toEqual([]);
  });

  test("a viewer who talks to the server directly, without the screen, still can not change the board", async ({
    browser,
  }) => {
    const [ada, grace] = [await createUser("Ada"), await createUser("Grace")];
    const owner = await newBoard(browser, ada);
    await drawRectangle(owner.page, [200, 200], [380, 300]);
    await expect(owner.canvas).toHaveAttribute("data-element-count", "1");
    const link = await inviteLink(owner.page, "viewer");
    const viewer = await open(browser, link, grace); // this makes Grace a viewer
    await expect(viewer.page.getByTestId("my-role")).toHaveAttribute("data-role", "viewer");

    // Grace's own program: a document connected with her login, writing a shape into the board
    const doc = new Y.Doc();
    const provider = new WebsocketProvider(SYNC, `board-${owner.boardId}`, doc, {
      WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket,
      disableBc: true,
      params: { token: grace.token },
    });
    try {
      await expect.poll(() => provider.synced, { timeout: 10_000 }).toBe(true);
      expect(doc.getMap("elements").size).toBe(1); // she can read the board
      const sneaky = new Y.Map<unknown>(
        Object.entries({ id: "sneaky", type: "rectangle", x: 10, y: 10, width: 50, height: 50 }),
      );
      doc.transact(() => {
        doc.getMap("elements").set("sneaky", sneaky);
        doc.getArray("order").push(["sneaky"]);
      });
      await owner.page.waitForTimeout(1200);
      await expect(owner.canvas).toHaveAttribute("data-element-count", "1");
      await expect(viewer.page.getByTestId("board-canvas")).toHaveAttribute(
        "data-element-count",
        "1",
      );
    } finally {
      provider.destroy();
    }

    // and a person who is not on the board at all can not even connect
    const eve = await createUser("Eve");
    const outsiderDoc = new Y.Doc();
    const outsider = new WebsocketProvider(SYNC, `board-${owner.boardId}`, outsiderDoc, {
      WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket,
      disableBc: true,
      params: { token: eve.token },
    });
    try {
      await owner.page.waitForTimeout(1500);
      expect(outsider.synced).toBe(false);
      expect(outsiderDoc.getMap("elements").size).toBe(0);
    } finally {
      outsider.destroy();
    }
  });

  test("an invite with the edit role lets somebody draw, and both see each other's shapes", async ({
    browser,
  }) => {
    const [ada, grace] = [await createUser("Ada"), await createUser("Grace")];
    const owner = await newBoard(browser, ada);
    const link = await inviteLink(owner.page, "editor");
    const editor = await open(browser, link, grace);
    const canvas = editor.page.getByTestId("board-canvas");
    await expect(editor.page.getByTestId("my-role")).toHaveAttribute("data-role", "editor");
    await expect(editor.page.getByTestId("tool-rectangle")).toBeVisible();

    await drawRectangle(editor.page, [200, 200], [380, 300]);
    await expect(owner.canvas).toHaveAttribute("data-element-count", "1");
    await drawRectangle(owner.page, [500, 200], [640, 300]);
    await expect(canvas).toHaveAttribute("data-element-count", "2");
  });

  test("the owner changes a role, and it takes effect while the person is on the board", async ({
    browser,
  }) => {
    const [ada, grace] = [await createUser("Ada"), await createUser("Grace")];
    const owner = await newBoard(browser, ada);
    const link = await inviteLink(owner.page, "viewer");
    const guest = await open(browser, link, grace);
    await expect(guest.page.getByTestId("my-role")).toHaveAttribute("data-role", "viewer");
    await expect(guest.page.getByTestId("tool-rectangle")).toHaveCount(0);

    await owner.page.getByTestId("share-board").click();
    const row = owner.page.locator('[data-testid="member-row"][data-member-name="Grace"]');
    await expect(row).toHaveAttribute("data-member-role", "viewer");
    await row.getByTestId("member-role").selectOption("editor");
    await expect(row).toHaveAttribute("data-member-role", "editor");
    await owner.page.getByTestId("close-share").click();

    // the guest's screen notices (the role is looked up again every second in the tests)
    await expect(guest.page.getByTestId("my-role")).toHaveAttribute("data-role", "editor", {
      timeout: 15_000,
    });
    await expect(guest.page.getByTestId("tool-rectangle")).toBeVisible();
    await drawRectangle(guest.page, [200, 200], [380, 300]);
    await expect(owner.canvas).toHaveAttribute("data-element-count", "1");
  });

  test("the owner removes somebody, who is then cut off", async ({ browser }) => {
    const [ada, grace] = [await createUser("Ada"), await createUser("Grace")];
    const owner = await newBoard(browser, ada);
    const link = await inviteLink(owner.page, "editor");
    const guest = await open(browser, link, grace);
    await expect(guest.page.getByTestId("connection-status")).toHaveAttribute(
      "data-status",
      "connected",
    );

    await owner.page.getByTestId("share-board").click();
    await owner.page
      .locator('[data-testid="member-row"][data-member-name="Grace"]')
      .getByTestId("remove-member")
      .click();
    await expect(owner.page.locator('[data-testid="member-row"]')).toHaveCount(1);
    await owner.page.getByTestId("close-share").click();

    await expect(guest.page.getByTestId("board-unavailable")).toBeVisible({ timeout: 15_000 });
    // and the board does not open for her any more
    const again = await open(browser, `/boards/${owner.boardId}`, grace);
    await expect(again.page.getByTestId("board-unavailable")).toBeVisible();
  });

  test("an invite that was switched off does not work any more", async ({ browser }) => {
    const [ada, grace] = [await createUser("Ada"), await createUser("Grace")];
    const owner = await newBoard(browser, ada);
    const link = await inviteLink(owner.page, "viewer");
    await owner.page.getByTestId("share-board").click();
    await expect(owner.page.getByTestId("invite-row")).toHaveCount(1);
    await owner.page.getByTestId("revoke-invite").click();
    await expect(owner.page.getByTestId("invite-row")).toHaveCount(0);

    const guest = await open(browser, link, grace);
    await expect(guest.page.getByTestId("join-failed")).toBeVisible();
  });

  test("only the owner can invite or change roles", async ({ browser }) => {
    const [ada, grace] = [await createUser("Ada"), await createUser("Grace")];
    const owner = await newBoard(browser, ada);
    const link = await inviteLink(owner.page, "editor");
    const editor = await open(browser, link, grace);
    await expect(editor.page.getByTestId("my-role")).toHaveAttribute("data-role", "editor");
    await editor.page.getByTestId("share-board").click();
    await expect(editor.page.getByTestId("create-invite")).toHaveCount(0);
    await expect(editor.page.getByTestId("member-role")).toHaveCount(0);
    await expect(editor.page.getByTestId("remove-member")).toHaveCount(0);
    await expect(editor.page.getByTestId("member-row")).toHaveCount(2);
  });

  test("a link that is not an invite says so", async ({ browser }) => {
    const grace = await createUser("Grace");
    const bad = await open(browser, "/join/not-a-real-invite", grace);
    await expect(bad.page.getByTestId("join-failed")).toBeVisible();
    const unknown = await open(browser, `/join/${"A".repeat(43)}`, grace);
    await expect(unknown.page.getByTestId("join-failed")).toBeVisible();
  });
});

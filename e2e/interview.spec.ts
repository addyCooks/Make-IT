import { expect, test as base, type Browser, type Page } from "@playwright/test";
import { createUser, signInAs, type TestUser } from "./support/accounts";

// These tests talk to a PRETEND Groq (dev-backend/fakeGroq.mjs): playwright.config.ts gives the app's server a fake
// key and the pretend address, so the real Groq and the real key are never used.

/**
 * The server asks for a sign-in before it spends the AI credit (playwright.config.ts turns that on, like a real
 * deployment), so every test here starts as a signed-in person unless it says otherwise.
 */
const test = base.extend({
  page: async ({ browser }, provide) => {
    const user = await createUser("Interviewee");
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await signInAs(context, user);
    await provide(await context.newPage());
    await context.close();
  },
});

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 8 });
  await page.mouse.up();
}

/** A rectangle (260 x 150, top-left at x, y) with a name written inside it. */
async function drawBox(page: Page, x: number, y: number, name: string) {
  await page.keyboard.press("2");
  await drag(page, [x, y], [x + 260, y + 150]);
  await page.keyboard.press("8");
  await page.mouse.click(x + 15, y + 10);
  await page.keyboard.type(name);
  await page.keyboard.press("Escape");
}

async function openBoard(page: Page) {
  await page.goto("/board?devtools=off");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]");
  return canvas;
}

async function startInterview(
  page: Page,
  options: { topic?: string; custom?: string; minutes?: number } = {},
) {
  await page.getByTestId("interview-button").click();
  await expect(page.getByTestId("interview-start-dialog")).toBeVisible();
  if (options.custom !== undefined) {
    await page.getByTestId("interview-topic-custom-choice").check();
    await page.getByTestId("interview-topic-custom").fill(options.custom);
  } else {
    await page.getByTestId(`interview-topic-${options.topic ?? "whatsapp"}`).check();
  }
  await page.getByTestId(`interview-minutes-${options.minutes ?? 45}`).check();
  await page.getByTestId("interview-start").click();
  await expect(page.getByTestId("interview-panel")).toBeVisible();
}

const messages = (page: Page) => page.getByTestId("interview-message");
const lastMessage = (page: Page) => messages(page).last();

async function ask(page: Page) {
  const before = await page.getByTestId("interview-message").count();
  await page.getByTestId("interview-ask").click();
  await expect(messages(page)).toHaveCount(before + 1);
}

async function finish(page: Page) {
  await page.getByTestId("interview-finish").click();
  await page.getByTestId("interview-finish-confirm").click();
  await expect(page.getByTestId("interview-score")).toBeVisible();
}

test("a practice interview: pick a topic, draw, ask the interviewer, reply, and get a score", async ({
  page,
}) => {
  test.slow(); // about 20 seconds of steps on a quiet computer: the usual 30 are too few when it is busy
  const canvas = await openBoard(page);

  await test.step("the start screen: choose a topic and a length, and the clock starts", async () => {
    await startInterview(page, { topic: "whatsapp", minutes: 45 });
    await expect(page.getByTestId("interview-topic-title")).toHaveText("Design WhatsApp");
    const timer = page.getByTestId("interview-timer");
    await expect(timer).toBeVisible();
    const seconds = Number(await timer.getAttribute("data-seconds-left"));
    expect(seconds).toBeGreaterThan(2690);
    expect(seconds).toBeLessThanOrEqual(2700);
    await expect(timer).toContainText(/4[45]:\d\d/);
  });

  await test.step("with nothing drawn the interviewer asks about the requirements", async () => {
    await ask(page);
    await expect(lastMessage(page)).toHaveAttribute("data-role", "interviewer");
    await expect(lastMessage(page)).toContainText("requirements for Design WhatsApp");
  });

  await test.step("once boxes are drawn, the question is about what is on the board", async () => {
    await drawBox(page, 60, 150, "Client");
    await drawBox(page, 400, 150, "API Server");
    await expect(canvas).toHaveAttribute("data-element-count", "4");
    await ask(page);
    await expect(lastMessage(page)).toContainText("What happens if API Server fails?");
  });

  await test.step("the candidate can reply, and the reply goes into the chat", async () => {
    await page
      .getByTestId("interview-reply-input")
      .fill("I would add a second server behind a load balancer.");
    await page.getByTestId("interview-reply-send").click();
    await expect(lastMessage(page)).toHaveAttribute("data-role", "candidate");
    await expect(lastMessage(page)).toContainText("second server");
    await expect(page.getByTestId("interview-reply-input")).toHaveValue("");
    await ask(page);
    await expect(lastMessage(page)).toContainText("What happens if Client fails?");
  });

  await test.step("ending the interview asks first, and then shows the scores", async () => {
    await page.getByTestId("interview-finish").click();
    await page.getByTestId("interview-finish-cancel").click();
    await expect(page.getByTestId("interview-score")).toHaveCount(0); // cancelled: still running
    await finish(page);
    // the pretend AI scores from what it was sent: 2 boxes, 1 reply
    await expect(page.locator('[data-criterion="scalability"]')).toHaveAttribute("data-score", "4");
    await expect(page.locator('[data-criterion="reliability"]')).toHaveAttribute("data-score", "5");
    await expect(page.locator('[data-criterion="dataDesign"]')).toHaveAttribute("data-score", "6");
    await expect(page.locator('[data-criterion="communication"]')).toHaveAttribute(
      "data-score",
      "6",
    );
    await expect(page.getByTestId("interview-overall")).toContainText("5.3");
    await expect(page.getByTestId("interview-strength")).toHaveCount(3);
    await expect(page.getByTestId("interview-improvement")).toHaveCount(3);
    await expect(page.getByTestId("interview-strength").first()).toContainText("Client");
    await expect(page.getByTestId("interview-ask")).toHaveCount(0); // it is over
  });

  await test.step("after a reload the panel stays out of the way, and the result is one press away", async () => {
    await page.reload();
    await expect(page.getByTestId("board-canvas")).toBeVisible();
    await expect(page.getByTestId("interview-panel")).toHaveCount(0);
    await page.getByTestId("interview-button").click();
    await expect(page.getByTestId("interview-score")).toBeVisible();
    await expect(page.getByTestId("interview-overall")).toContainText("5.3");
  });

  await test.step("another interview can be started", async () => {
    await page.getByTestId("interview-new").click();
    await expect(page.getByTestId("interview-start-dialog")).toBeVisible();
  });
});

test("an interview that was running comes back after a reload, with the same chat", async ({
  page,
}) => {
  await openBoard(page);
  await startInterview(page, { topic: "uber", minutes: 30 });
  await ask(page);
  await page
    .getByTestId("interview-reply-input")
    .fill("Drivers send their location every few seconds.");
  await page.getByTestId("interview-reply-send").click();
  await expect(messages(page)).toHaveCount(2);

  await page.reload();
  await expect(page.getByTestId("interview-panel")).toBeVisible();
  await expect(page.getByTestId("interview-topic-title")).toHaveText("Design Uber");
  await expect(messages(page)).toHaveCount(2);
  const seconds = Number(
    await page.getByTestId("interview-timer").getAttribute("data-seconds-left"),
  );
  expect(seconds).toBeLessThanOrEqual(1800);
  expect(seconds).toBeGreaterThan(1700);
});

test("a topic of your own, and what the start screen refuses", async ({ page }) => {
  await openBoard(page);
  await page.getByTestId("interview-button").click();
  await page.getByTestId("interview-topic-custom-choice").check();
  await page.getByTestId("interview-start").click(); // no topic written yet
  await expect(page.getByTestId("interview-start-error")).toBeVisible();
  await expect(page.getByTestId("interview-panel")).toHaveCount(0);

  await page.getByTestId("interview-topic-custom").fill("Design a parking app");
  await page.getByTestId("interview-start").click();
  await expect(page.getByTestId("interview-topic-title")).toHaveText("Design a parking app");
});

test("Escape closes the start screen without starting anything", async ({ page }) => {
  await openBoard(page);
  await page.getByTestId("interview-button").click();
  await expect(page.getByTestId("interview-start-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("interview-start-dialog")).toHaveCount(0);
  await expect(page.getByTestId("interview-timer")).toHaveCount(0);
});

test("when the AI refuses, the interview says why and goes on", async ({ page }) => {
  await openBoard(page);
  await startInterview(page, { custom: "Design [rate-limit] chat" });
  await page.getByTestId("interview-ask").click();
  const error = page.getByTestId("interview-error");
  await expect(error).toBeVisible();
  await expect(error).toContainText("free limit");
  await expect(error).toContainText("7 seconds");
  await expect(messages(page)).toHaveCount(0);
  await expect(page.getByTestId("interview-ask")).toBeEnabled(); // and it can be tried again
});

test("an evaluation that is unreadable the first time is asked for again", async ({ page }) => {
  await openBoard(page);
  await startInterview(page, { custom: "Design [bad-json] app" });
  await finish(page);
  await expect(page.getByTestId("interview-overall")).toBeVisible();
});

test("the clock counts down, and says when time is up", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-06-01T10:00:00Z") });
  await openBoard(page);
  await startInterview(page, { topic: "rate-limiter", minutes: 30 });
  const timer = page.getByTestId("interview-timer");
  await expect(timer).toContainText("30:00");
  await page.clock.fastForward("29:50");
  await expect(timer).toContainText("00:10");
  await expect(page.getByTestId("interview-timeup")).toHaveCount(0);
  await page.clock.fastForward("00:15");
  await expect(timer).toContainText("00:00");
  await expect(page.getByTestId("interview-timeup")).toBeVisible();
  await ask(page); // asking still works after time is up
  await finish(page);
});

test("the interview panel and the code panel take turns on the right", async ({ page }) => {
  await openBoard(page);
  await startInterview(page, { topic: "url-shortener", minutes: 60 });
  await page.getByTestId("code-button").click();
  await expect(page.getByTestId("code-panel")).toBeVisible();
  await expect(page.getByTestId("interview-panel")).toHaveCount(0);
  await expect(page.getByTestId("interview-timer")).toBeVisible(); // the clock keeps running on the board

  await page.getByTestId("interview-timer").click();
  await expect(page.getByTestId("interview-panel")).toBeVisible();
  await expect(page.getByTestId("code-panel")).toHaveCount(0);

  await page.getByTestId("interview-close").click();
  await expect(page.getByTestId("interview-panel")).toHaveCount(0);
  await expect(page.getByTestId("interview-timer")).toBeVisible(); // closing the panel does not end the interview
});

/** A browser of its own, signed in as this person (or not signed in), on the board. */
async function boardAs(browser: Browser, user: TestUser | null) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  if (user) await signInAs(context, user);
  const page = await context.newPage();
  await page.goto("/board?devtools=off");
  await expect(page.getByTestId("board-canvas")).toHaveAttribute("data-elements", "[]");
  return { context, page };
}

test.describe("saved interviews", () => {
  test("a finished interview is saved to the account, listed, opened and deleted", async ({
    browser,
  }) => {
    const user = await createUser("Interviewee");
    const { context, page } = await boardAs(browser, user);

    await startInterview(page, { topic: "uber", minutes: 30 });
    await drawBox(page, 60, 150, "Rider App");
    await ask(page);
    await page
      .getByTestId("interview-reply-input")
      .fill("Riders send their location to the matching service.");
    await page.getByTestId("interview-reply-send").click();
    await finish(page);

    await test.step("the panel says it was saved", async () => {
      const status = page.getByTestId("interview-save-status");
      await expect(status).toHaveAttribute("data-status", "saved");
      await expect(status).toContainText("Saved to your account");
    });

    await test.step("it is still marked as saved after a reload (and not saved a second time)", async () => {
      await page.reload();
      await page.getByTestId("interview-button").click();
      await expect(page.getByTestId("interview-save-status")).toHaveAttribute(
        "data-status",
        "saved",
      );
    });

    await test.step("the interviews page lists it", async () => {
      await page.getByTestId("interview-history-link").click();
      await expect(page).toHaveURL(/\/interviews$/);
      const rows = page.getByTestId("saved-interview");
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).toContainText("Design Uber");
      await expect(rows.first()).toContainText("30 min");
    });

    await test.step("opening one shows the score, the chat and the board as the AI saw it", async () => {
      await page.getByTestId("saved-interview").first().click();
      const detail = page.getByTestId("saved-interview-detail");
      await expect(detail).toBeVisible();
      await expect(detail.getByTestId("interview-overall")).toBeVisible();
      await expect(detail.getByTestId("saved-chat-line")).toHaveCount(2);
      await expect(detail).toContainText("Rider App");
      await expect(detail).toContainText("Riders send their location");
    });

    await test.step("the board can be downloaded to open again", async () => {
      const download = page.waitForEvent("download");
      await page.getByTestId("saved-interview-download").click();
      const file = await download;
      expect(file.suggestedFilename()).toMatch(/.makeit$/);
      const text = Buffer.concat(await (await file.createReadStream()).toArray()).toString("utf8");
      expect(text).toContain("Rider App");
    });

    await test.step("deleting asks first, and then it is gone", async () => {
      await page.getByTestId("saved-interview-delete").click();
      await page.getByTestId("saved-interview-delete-cancel").click();
      await expect(page.getByTestId("saved-interview")).toHaveCount(1);
      await page.getByTestId("saved-interview-delete").click();
      await page.getByTestId("saved-interview-delete-confirm").click();
      await expect(page.getByTestId("saved-interview")).toHaveCount(0);
      await expect(page.getByTestId("saved-interviews-empty")).toBeVisible();
    });
    await context.close();
  });

  test("without a sign-in the interviewer says to sign in (and nothing is spent)", async ({
    browser,
  }) => {
    const { context, page } = await boardAs(browser, null);
    await startInterview(page, { topic: "rate-limiter", minutes: 30 });
    await page.getByTestId("interview-ask").click();
    const error = page.getByTestId("interview-error");
    await expect(error).toBeVisible();
    await expect(error).toContainText("Sign in to use the AI interviewer");
    await expect(messages(page)).toHaveCount(0);
    await expect(page.getByTestId("interview-ask")).toBeEnabled();
    await context.close();
  });

  test("another person never sees my interviews", async ({ browser }) => {
    const me = await createUser("Me Interviewee");
    const mine = await boardAs(browser, me);
    await startInterview(mine.page, { topic: "whatsapp", minutes: 45 });
    await finish(mine.page);
    await expect(mine.page.getByTestId("interview-save-status")).toHaveAttribute(
      "data-status",
      "saved",
    );

    const other = await createUser("Somebody Else");
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await signInAs(context, other);
    const page = await context.newPage();
    await page.goto("/interviews");
    await expect(page.getByTestId("saved-interviews-empty")).toBeVisible();
    await expect(page.getByTestId("saved-interview")).toHaveCount(0);
    await context.close();
    await mine.context.close();
  });

  test("the interviews page asks for a sign-in", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto("/interviews");
    await expect(page.getByTestId("sign-in-panel")).toBeVisible();
    await context.close();
  });
});

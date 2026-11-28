import { expect, test, type Page } from "@playwright/test";

// These tests talk to a PRETEND Groq (dev-backend/fakeGroq.mjs): playwright.config.ts gives the app's server a fake
// key and the pretend address, so the real Groq and the real key are never used.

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

  await test.step("the result is still there after a reload", async () => {
    await page.reload();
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

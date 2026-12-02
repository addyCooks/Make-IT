import { expect, test, type Page } from "@playwright/test";

// Phone layout (Phase 18): the board and the pages fit common phone widths, not just 390 px (touch.spec.ts covers
// that one in more depth). 320 is the smallest phone still in use, 360 the most common Android width.

const WIDTHS = [320, 360, 390];

test.use({ hasTouch: true, isMobile: true });

const BOARD_BUTTONS = [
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

for (const width of WIDTHS) {
  test.describe(`${width} px wide`, () => {
    test.use({ viewport: { width, height: 780 } });

    test("every button on the board is on the screen, big enough, and not on top of another", async ({
      page,
    }) => {
      await page.goto("/board?devtools=off");
      await expect(page.getByTestId("board-canvas")).toHaveAttribute("data-elements", "[]");
      const boxes: { id: string; x: number; y: number; width: number; height: number }[] = [];
      for (const id of BOARD_BUTTONS) {
        const locator = page.getByTestId(id);
        await expect(locator, `${id} is missing`).toBeVisible();
        const box = (await locator.boundingBox())!;
        expect(box.x, `${id} is cut off on the left`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${id} is cut off on the right`).toBeLessThanOrEqual(width + 0.5);
        expect(box.width, `${id} is too narrow to press`).toBeGreaterThanOrEqual(36);
        expect(box.height, `${id} is too short to press`).toBeGreaterThanOrEqual(36);
        const top = await page.evaluate(
          ([x, y]) =>
            document.elementFromPoint(x, y)?.closest("[data-testid]")?.getAttribute("data-testid"),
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

    test("the toolbar does not scroll sideways: every tool shows", async ({ page }) => {
      await page.goto("/board?devtools=off");
      const toolbar = page.getByRole("toolbar");
      await expect(toolbar).toBeVisible();
      const { scrollWidth, clientWidth } = await toolbar.evaluate((el) => ({
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
      }));
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth + 1);
    });

    for (const path of ["/", "/boards", "/interviews", "/join/some-token"]) {
      test(`${path} does not scroll sideways, and no button or link sticks out`, async ({
        page,
      }) => {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        const problems = await stickingOut(page, width);
        expect(problems).toEqual([]);
      });
    }
  });
}

/** What reaches past the sides of the screen: the page itself, or a visible control that is not inside something that scrolls. */
async function stickingOut(page: Page, width: number): Promise<string[]> {
  return page.evaluate((screenWidth) => {
    const problems: string[] = [];
    const root = document.documentElement;
    if (root.scrollWidth > screenWidth + 1) {
      problems.push(`the page is ${root.scrollWidth} px wide`);
    }
    const scrolls = (el: Element | null) => {
      for (let node = el?.parentElement; node; node = node.parentElement) {
        const overflow = getComputedStyle(node).overflowX;
        if (overflow === "auto" || overflow === "scroll") return true;
      }
      return false;
    };
    for (const el of document.querySelectorAll("a, button, input, select, textarea, h1, h2")) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (getComputedStyle(el).visibility === "hidden") continue;
      if (scrolls(el)) continue;
      if (rect.left < -0.5 || rect.right > screenWidth + 0.5) {
        const label = (el.textContent ?? "").trim().slice(0, 24) || el.tagName.toLowerCase();
        problems.push(`${label} runs from ${Math.round(rect.left)} to ${Math.round(rect.right)}`);
      }
    }
    return problems;
  }, width);
}

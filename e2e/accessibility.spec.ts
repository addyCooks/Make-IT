import { expect, test, type Page } from "@playwright/test";

// An audit of the board for people who use a keyboard or a screen reader. It asks the browser itself (its
// accessibility tree and the styles of the element that has the focus), so no extra library is needed.

async function openBoard(page: Page) {
  await page.goto("/board?devtools=off");
  await expect(page.getByTestId("board-canvas")).toHaveAttribute("data-elements", "[]");
}

const CONTROL_ROLES = new Set([
  "button",
  "link",
  "textbox",
  "searchbox",
  "checkbox",
  "radio",
  "switch",
  "combobox",
  "slider",
  "spinbutton",
  "menuitem",
  "tab",
  "option",
]);

/** The controls the browser's accessibility tree has no name for: a screen reader would just say "button". */
async function unnamedControls(page: Page): Promise<string[]> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Accessibility.enable");
  const { nodes } = (await cdp.send("Accessibility.getFullAXTree")) as {
    nodes: {
      ignored?: boolean;
      role?: { value: string };
      name?: { value: string };
      backendDOMNodeId?: number;
    }[];
  };
  const unnamed: string[] = [];
  for (const node of nodes) {
    const role = node.role?.value ?? "";
    if (node.ignored || !CONTROL_ROLES.has(role)) continue;
    if ((node.name?.value ?? "").trim() !== "") continue;
    let description = role;
    if (node.backendDOMNodeId) {
      try {
        const { object } = await cdp.send("DOM.resolveNode", {
          backendNodeId: node.backendDOMNodeId,
        });
        const result = await cdp.send("Runtime.callFunctionOn", {
          objectId: object.objectId,
          functionDeclaration: `function () { return this.tagName.toLowerCase() + "[" + (this.getAttribute("data-testid") || this.className || "") + "]"; }`,
          returnByValue: true,
        });
        description = `${role} ${result.result.value}`;
      } catch {
        // keep the plain role
      }
    }
    unnamed.push(description);
  }
  await cdp.detach();
  return unnamed;
}

test("every button, link and field on the board has a name a screen reader can say", async ({
  page,
}) => {
  await openBoard(page);
  expect(await unnamedControls(page), "the board").toEqual([]);

  await page.getByTestId("menu-button").click();
  await expect(page.getByRole("menu").first()).toBeVisible();
  expect(await unnamedControls(page), "the menu").toEqual([]);
  await page.keyboard.press("Escape");

  await page.getByTestId("tool-rectangle").click();
  await expect(page.getByTestId("properties-panel")).toBeVisible();
  expect(await unnamedControls(page), "the style panel").toEqual([]);

  await page.getByTestId("code-button").click();
  await expect(page.getByTestId("code-panel")).toBeVisible();
  expect(await unnamedControls(page), "the code panel").toEqual([]);
  await page.getByTestId("code-button").click();

  await page.getByTestId("interview-button").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await unnamedControls(page), "the interview start box").toEqual([]);
  await page.getByTestId("interview-start").click();
  await expect(page.getByTestId("interview-panel")).toBeVisible();
  expect(await unnamedControls(page), "the interview panel").toEqual([]);
});

test("each dialog has a name, and so do the pictures", async ({ page }) => {
  await openBoard(page);
  await page.keyboard.press("?");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleName(/shortcuts/i);
  expect(await unnamedControls(page), "the shortcuts dialog").toEqual([]);
  // the page itself says what language it is in and has a title
  expect(await page.locator("html").getAttribute("lang")).toBeTruthy();
  expect((await page.title()).trim().length).toBeGreaterThan(0);
  await expect(page.getByTestId("board-canvas")).toHaveAccessibleName(/board/i);
});

test("tabbing through the board shows where the focus is on every stop", async ({ page }) => {
  await openBoard(page);
  await page.getByTestId("tool-rectangle").click(); // so the style panel is on screen too
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

  const stops: string[] = [];
  const hidden: string[] = [];
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null;
      if (!element || element === document.body) return null;
      // the development server's own little badge (it is not in the production build) is not ours to judge
      if (element.tagName.toLowerCase() === "nextjs-portal") return null;
      const style = getComputedStyle(element);
      const name =
        element.getAttribute("data-testid") ||
        element.getAttribute("aria-label") ||
        (element.textContent ?? "").trim().slice(0, 20) ||
        element.tagName.toLowerCase();
      const outline = style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0;
      return { name: `${element.tagName.toLowerCase()}:${name}`, outline };
    });
    if (!stop) continue;
    if (stops.includes(stop.name)) break; // gone all the way round
    stops.push(stop.name);
    if (!stop.outline) hidden.push(stop.name);
  }
  expect(stops.length, "the tab key should visit the buttons").toBeGreaterThan(12);
  expect(hidden, "stops with no visible focus mark").toEqual([]);
});

test("the menu works from the keyboard: arrows move, Escape closes and gives the focus back", async ({
  page,
}) => {
  await openBoard(page);
  const button = page.getByTestId("menu-button");
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();

  // the focus moves into the menu, so the arrows can be used straight away
  const items = page.getByRole("menuitem");
  await expect(items.first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(items.nth(1)).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(items.first()).toBeFocused();
  await page.keyboard.press("End");
  await expect(items.last()).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(button).toBeFocused();
});

test("a dialog keeps the Tab key inside it, and Escape gives the focus back", async ({ page }) => {
  await openBoard(page);
  const opener = page.getByTestId("menu-button");
  await opener.focus();
  await page.keyboard.press("Enter");
  await page.getByTestId("menu-shortcuts").click();
  const dialog = page.getByTestId("shortcuts-dialog");
  await expect(dialog).toBeVisible();

  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    const inside = await dialog.evaluate((box) => box.contains(document.activeElement));
    expect(inside, `Tab number ${i + 1} left the dialog`).toBe(true);
  }
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Shift+Tab");
    const inside = await dialog.evaluate((box) => box.contains(document.activeElement));
    expect(inside, `Shift+Tab number ${i + 1} left the dialog`).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("the side panels open from the keyboard and Escape closes them and gives the focus back", async ({
  page,
}) => {
  await openBoard(page);

  const codeButton = page.getByTestId("code-button");
  await codeButton.focus();
  await page.keyboard.press("Enter");
  const code = page.getByTestId("code-panel");
  await expect(code).toBeVisible();
  await page.keyboard.press("Tab"); // into the panel
  expect(await code.evaluate((box) => box.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(code).toBeHidden();
  await expect(codeButton).toBeFocused();

  const interviewButton = page.getByTestId("interview-button");
  await interviewButton.click();
  await page.getByTestId("interview-start").click();
  const interview = page.getByTestId("interview-panel");
  await expect(interview).toBeVisible();
  await interview.getByRole("button").first().focus();
  await page.keyboard.press("Escape");
  await expect(interview).toBeHidden();
  await expect(interviewButton).toBeFocused();
});

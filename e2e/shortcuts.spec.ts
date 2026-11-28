import { expect, test, type Page } from "@playwright/test";

async function openBoard(page: Page) {
  await page.goto("/board?devtools=off");
  await expect(page.getByTestId("board-canvas")).toHaveAttribute("data-elements", "[]");
}

test("the question mark opens the keyboard shortcuts, and closes them again", async ({ page }) => {
  await openBoard(page);
  await page.keyboard.press("?");
  const dialog = page.getByTestId("shortcuts-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Tools");
  await expect(dialog).toContainText("Rectangle");
  await expect(dialog).toContainText("Undo");
  await expect(dialog).toContainText("Pan the board");
  await expect(dialog.locator("kbd").first()).toBeVisible();

  await page.keyboard.press("?"); // the same key puts it away again
  await expect(dialog).toHaveCount(0);

  await page.keyboard.press("?");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("it can also be opened with the help button and from the menu", async ({ page }) => {
  await openBoard(page);
  await page.getByTestId("help-button").click();
  await expect(page.getByTestId("shortcuts-dialog")).toBeVisible();
  await page.getByTestId("shortcuts-close").click();
  await expect(page.getByTestId("shortcuts-dialog")).toHaveCount(0);

  await page.getByTestId("menu-button").click();
  await page.getByTestId("menu-shortcuts").click();
  await expect(page.getByTestId("shortcuts-dialog")).toBeVisible();
});

test("a question mark typed into a text box is just a character", async ({ page }) => {
  await openBoard(page);
  await page.keyboard.press("8"); // the text tool
  await page.mouse.click(300, 300);
  await page.keyboard.type("Why?");
  await expect(page.getByTestId("shortcuts-dialog")).toHaveCount(0);
  await expect(page.getByTestId("text-editor")).toHaveValue("Why?");
});

test("while the help is open the board's keys do nothing, and the tool is still the same afterwards", async ({
  page,
}) => {
  await openBoard(page);
  await page.keyboard.press("2");
  await expect(page.getByTestId("tool-rectangle")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("?");
  await page.keyboard.press("5"); // would pick the arrow tool
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("tool-rectangle")).toHaveAttribute("aria-pressed", "true");
});

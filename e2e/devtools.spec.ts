import { expect, test } from "@playwright/test";

test("the dev panel shows the frame rate and adds shapes that undo takes away again", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]");

  await expect(page.getByTestId("dev-panel")).toBeVisible();
  await expect(page.getByTestId("dev-fps")).toHaveText(/^\d+ FPS$/);

  await page.getByTestId("dev-add-1000").click();
  await expect(canvas).toHaveAttribute("data-element-count", "1000");
  await expect(page.getByTestId("dev-shapes")).toContainText("1,000");

  await page.getByTestId("dev-add-5000").click();
  await expect(canvas).toHaveAttribute("data-element-count", "6000");

  // each button press is one undo step
  await page.getByTestId("undo-button").click();
  await expect(canvas).toHaveAttribute("data-element-count", "1000");
  await page.getByTestId("undo-button").click();
  await expect(canvas).toHaveAttribute("data-element-count", "0");
});

test("the dev panel can remove the stress shapes again and leaves other shapes alone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]");

  await page.keyboard.press("2");
  await page.mouse.move(300, 250);
  await page.mouse.down();
  await page.mouse.move(420, 330, { steps: 4 });
  await page.mouse.up();
  await expect(canvas).toHaveAttribute("data-element-count", "1");

  await page.getByTestId("dev-add-1000").click();
  await expect(canvas).toHaveAttribute("data-element-count", "1001");
  await page.getByTestId("dev-remove").click();
  await expect(canvas).toHaveAttribute("data-element-count", "1");
});

test("the dev panel can be switched off with ?devtools=off", async ({ page }) => {
  await page.goto("/board?devtools=off");
  await expect(page.getByTestId("board-canvas")).toHaveAttribute("data-elements", "[]");
  await expect(page.getByTestId("dev-panel")).toHaveCount(0);
});

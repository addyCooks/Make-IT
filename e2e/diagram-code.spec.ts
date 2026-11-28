import { expect, test, type Locator, type Page } from "@playwright/test";

interface Summary {
  type: string;
  selected?: boolean;
}

const elements = async (canvas: Locator): Promise<Summary[]> =>
  JSON.parse((await canvas.getAttribute("data-elements")) ?? "[]") as Summary[];

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 8 });
  await page.mouse.up();
}

/** A rectangle with the lines written inside it (260 x 150, top-left at x, y). */
async function drawBox(page: Page, x: number, y: number, lines: string[]) {
  await page.keyboard.press("2");
  await drag(page, [x, y], [x + 260, y + 150]);
  await page.keyboard.press("8");
  await page.mouse.click(x + 15, y + 10);
  for (const [index, line] of lines.entries()) {
    if (index > 0) await page.keyboard.press("Enter");
    await page.keyboard.type(line);
  }
  await page.keyboard.press("Escape");
}

/** An arrow from inside one box to inside another (below the words, so it sticks to the rectangles). */
async function arrowBetween(page: Page, from: [number, number], to: [number, number]) {
  await page.keyboard.press("5");
  await drag(page, [from[0] + 240, from[1] + 130], [to[0] + 240, to[1] + 130]);
}

async function openBoard(page: Page) {
  await page.goto("/board?devtools=off");
  const canvas = page.getByTestId("board-canvas");
  await expect(canvas).toHaveAttribute("data-elements", "[]");
  return canvas;
}

const code = (page: Page) => page.getByTestId("code-output");

test("an ER diagram turns into SQL and a Prisma schema as you draw, with foreign keys from arrows", async ({
  page,
}) => {
  const canvas = await openBoard(page);

  await test.step("the panel opens, and asks for a drawing while the board is empty", async () => {
    await page.getByTestId("code-button").click();
    await expect(page.getByTestId("code-panel")).toBeVisible();
    await expect(page.getByTestId("code-mode-er")).toBeChecked();
    await expect(page.getByTestId("code-empty")).toBeVisible();
  });

  await test.step("a table appears in the SQL as soon as it is drawn", async () => {
    await drawBox(page, 100, 150, ["users", "id: uuid pk", "email: text unique"]);
    await expect(canvas).toHaveAttribute("data-element-count", "2");
    await expect(code(page)).toContainText("CREATE TABLE users (");
    await expect(code(page)).toContainText("email text NOT NULL UNIQUE");
    await expect(page.getByTestId("code-empty")).toHaveCount(0);
  });

  await test.step("an arrow between two tables is a foreign key", async () => {
    await drawBox(page, 500, 150, ["orders", "id: uuid pk"]);
    await expect(canvas).toHaveAttribute("data-element-count", "4");
    await arrowBetween(page, [500, 150], [100, 150]);
    await expect(canvas).toHaveAttribute("data-element-count", "5");
    await expect(code(page)).toContainText("user_id uuid NOT NULL REFERENCES users (id)");
    // users is created before orders, which points at it
    const sql = (await code(page).textContent()) ?? "";
    expect(sql.indexOf("CREATE TABLE users")).toBeLessThan(sql.indexOf("CREATE TABLE orders"));
  });

  await test.step("the same drawing as a Prisma schema", async () => {
    await page.getByTestId("code-tab-prisma").click();
    await expect(code(page)).toContainText("model User {");
    await expect(code(page)).toContainText("orders Order[]");
    await expect(code(page)).toContainText("user   User");
  });

  await test.step("the code can be copied", async () => {
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.getByTestId("code-copy").click();
    await expect(page.getByTestId("toast")).toContainText("Copied");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain("model User {");
  });

  await test.step("and downloaded, as the file the tab is for", async () => {
    const download = page.waitForEvent("download");
    await page.getByTestId("code-download").click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("schema.prisma");
    const text = await (await file.createReadStream()).toArray();
    expect(Buffer.concat(text).toString("utf8")).toContain("model Order {");

    await page.getByTestId("code-tab-sql").click();
    const sqlDownload = page.waitForEvent("download");
    await page.getByTestId("code-download").click();
    expect((await sqlDownload).suggestedFilename()).toBe("schema.sql");
  });
});

test("a drawing that can not be converted says why, and selects what to fix", async ({ page }) => {
  const canvas = await openBoard(page);
  await page.getByTestId("code-button").click();
  await drawBox(page, 100, 150, ["users", "id: uuid pk"]);
  await expect(code(page)).toContainText("CREATE TABLE users");

  await test.step("an arrow that is not connected to a table", async () => {
    await page.keyboard.press("5");
    await drag(page, [500, 450], [700, 450]); // in the middle of nowhere
    const problem = page.getByTestId("code-problem");
    await expect(problem).toHaveCount(1);
    await expect(problem).toHaveAttribute("data-level", "error");
    await expect(problem).toContainText("An arrow is not connected to any table");
    await expect(code(page)).toHaveCount(0); // no code from a drawing that is wrong
  });

  await test.step("clicking the message selects the arrow", async () => {
    await page.getByTestId("code-problem").click();
    await expect
      .poll(async () => (await elements(canvas)).find((el) => el.type === "arrow")?.selected)
      .toBe(true);
  });

  await test.step("deleting the arrow brings the code back", async () => {
    await page.keyboard.press("Delete");
    await expect(page.getByTestId("code-problem")).toHaveCount(0);
    await expect(code(page)).toContainText("CREATE TABLE users");
  });

  await test.step("a table that has no primary key, and a warning that does not stop the code", async () => {
    await drawBox(page, 500, 150, ["notes", "title: text"]);
    await expect(page.getByTestId("code-problem")).toContainText(
      'Table "notes" has no primary key',
    );
    await page.keyboard.press("2");
    await drag(page, [100, 450], [200, 520]); // a rectangle with no words: only a warning
    await page.keyboard.press("Escape");
  });
});

test("a component tree turns into folders and files, downloaded as a zip", async ({ page }) => {
  const canvas = await openBoard(page);
  await page.getByTestId("code-button").click();
  await page.getByTestId("code-mode-components").check();
  await expect(page.getByTestId("code-empty")).toBeVisible();
  await page.mouse.click(640, 650); // back to the board: keys do not pick tools while a radio button has the focus

  await drawBox(page, 300, 100, ["App"]);
  await drawBox(page, 50, 400, ["Header"]);
  await drawBox(page, 550, 400, ["Footer"]);
  await expect(canvas).toHaveAttribute("data-element-count", "6");
  await arrowBetween(page, [300, 100], [50, 400]); // App renders Header
  await arrowBetween(page, [300, 100], [550, 400]); // App renders Footer

  await test.step("the folder tree and a file per component", async () => {
    const tree = page.getByTestId("code-folders");
    await expect(tree).toContainText("components/");
    await expect(tree).toContainText("App.tsx");
    await expect(tree).toContainText("Header.tsx");
    await expect(page.getByTestId("code-file")).toHaveCount(3);
  });

  await test.step("a file can be looked at", async () => {
    await expect(code(page)).toContainText("export function App()");
    await expect(code(page)).toContainText('import { Header } from "./Header/Header";');
    await page
      .locator('[data-testid="code-file"][data-path="components/App/Footer/Footer.tsx"]')
      .click();
    await expect(code(page)).toContainText("export function Footer()");
  });

  await test.step("all of it downloads as a zip", async () => {
    const download = page.waitForEvent("download");
    await page.getByTestId("code-download-zip").click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("components.zip");
    const bytes = Buffer.concat(await (await file.createReadStream()).toArray());
    expect(bytes.subarray(0, 4).toString("latin1")).toBe("PK\x03\x04");
    const text = bytes.toString("latin1");
    expect(text).toContain("components/App/App.tsx");
    expect(text).toContain("components/App/Header/Header.tsx");
    expect(text).toContain("export function Footer()");
  });

  await test.step("a component that renders itself is explained", async () => {
    await page.keyboard.press("5");
    await drag(page, [790, 530], [600, 500]); // from Footer to Footer
    await expect(page.getByTestId("code-problem").first()).toBeVisible();
  });
});

test("the panel closes, and the drawing is not changed by it", async ({ page }) => {
  const canvas = await openBoard(page);
  await drawBox(page, 100, 150, ["users", "id: uuid pk"]);
  await page.getByTestId("code-button").click();
  await expect(page.getByTestId("code-panel")).toBeVisible();
  await page.getByTestId("code-close").click();
  await expect(page.getByTestId("code-panel")).toHaveCount(0);
  await expect(canvas).toHaveAttribute("data-element-count", "2");
});

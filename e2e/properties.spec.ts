import { expect, test, type Locator, type Page } from "@playwright/test";

interface Style {
  strokeColor: string;
  backgroundColor: string;
  fillStyle: string;
  strokeWidth: number;
  strokeStyle: string;
  roughness: number;
  edges: string;
  opacity: number;
  fontSize?: number;
  fontFamily?: string;
}

interface Summary {
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  selected: boolean;
  text?: string;
  style: Style;
}

async function readElements(canvas: Locator): Promise<Summary[]> {
  return JSON.parse((await canvas.getAttribute("data-elements")) ?? "[]") as Summary[];
}

async function drag(page: Page, from: [number, number], to: [number, number]) {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 8 });
  await page.mouse.up();
}

test("changes the style of the selected shape with the properties panel", async ({ page }) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  const panel = page.getByTestId("properties-panel");
  const style = async () => (await readElements(canvas))[0].style;
  const button = (name: string) => page.getByTestId(name);

  await expect(canvas).toHaveAttribute("data-elements", "[]");
  await expect(panel).toBeHidden(); // nothing selected, nothing to change

  await page.keyboard.press("2");
  await drag(page, [250, 200], [450, 300]);
  await expect(panel).toBeVisible();

  await test.step("stroke colour: a swatch, and a typed hex code", async () => {
    await button("stroke-swatch-#e03131").click();
    await expect.poll(async () => (await style()).strokeColor).toBe("#e03131");
    await expect(button("stroke-swatch-#e03131")).toHaveAttribute("aria-pressed", "true");

    await button("stroke-hex").fill("#12ab34");
    await button("stroke-hex").press("Enter");
    await expect.poll(async () => (await style()).strokeColor).toBe("#12ab34");

    await button("stroke-hex").fill("not a colour");
    await button("stroke-hex").press("Enter");
    await expect(button("stroke-hex")).toHaveValue("#12ab34"); // a wrong code is put back
  });

  await test.step("background colour, and then the fill style that only makes sense with one", async () => {
    // a new shape starts with a random pastel, so it has a background and the fill style shows
    await expect(button("option-fillStyle-hachure")).toBeVisible();
    await button("background-swatch-transparent").click();
    await expect.poll(async () => (await style()).backgroundColor).toBe("transparent");
    await expect(button("option-fillStyle-hachure")).toBeHidden(); // no background, no fill style
    await button("background-swatch-#bfe0fd").click();
    await expect.poll(async () => (await style()).backgroundColor).toBe("#bfe0fd");
    await button("option-fillStyle-hachure").click();
    await expect.poll(async () => (await style()).fillStyle).toBe("hachure");
    await button("option-fillStyle-cross-hatch").click();
    await expect.poll(async () => (await style()).fillStyle).toBe("cross-hatch");
    await button("background-swatch-transparent").click();
    await expect.poll(async () => (await style()).backgroundColor).toBe("transparent");
    await expect(button("option-fillStyle-hachure")).toBeHidden();
  });

  await test.step("stroke width, stroke style, roughness and edges", async () => {
    await button("option-strokeWidth-4").click();
    await expect.poll(async () => (await style()).strokeWidth).toBe(4);
    await button("option-strokeStyle-dashed").click();
    await expect.poll(async () => (await style()).strokeStyle).toBe("dashed");
    await button("option-roughness-2").click();
    await expect.poll(async () => (await style()).roughness).toBe(2);
    await button("option-edges-sharp").click();
    await expect.poll(async () => (await style()).edges).toBe("sharp");
  });

  await test.step("opacity, from the slider", async () => {
    await button("opacity-slider").fill("40");
    await expect.poll(async () => (await style()).opacity).toBe(40);
  });

  await test.step("one undo takes back one change, and the panel shows it", async () => {
    await page.keyboard.press("Control+z"); // the opacity
    await expect.poll(async () => (await style()).opacity).toBe(100);
    await expect(button("opacity-slider")).toHaveValue("100");
    await expect.poll(async () => (await style()).edges).toBe("sharp"); // the change before is still there
    await page.keyboard.press("Control+z"); // the edges
    await expect.poll(async () => (await style()).edges).toBe("round");
    await expect(button("option-edges-round")).toHaveAttribute("aria-pressed", "true");
  });

  await test.step("the panel goes away with the selection", async () => {
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  });
});

test("changes many shapes at once, and shows when they differ", async ({ page }) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  const styles = async () => (await readElements(canvas)).map((el) => el.style);
  const button = (name: string) => page.getByTestId(name);

  await expect(canvas).toHaveAttribute("data-elements", "[]");
  await page.keyboard.press("2");
  await drag(page, [150, 200], [300, 300]); // a rectangle
  await page.keyboard.press("4");
  await drag(page, [400, 200], [550, 300]); // an ellipse
  await page.keyboard.press("5");
  await drag(page, [150, 400], [550, 400]); // an arrow, which has no fill

  await page.keyboard.press("Control+a");
  await button("stroke-swatch-#2f9e44").click();
  await button("background-swatch-#fff1a8").click();
  await button("option-strokeWidth-1").click();
  await expect
    .poll(async () => (await styles()).map((s) => s.strokeColor))
    .toEqual(["#2f9e44", "#2f9e44", "#2f9e44"]);
  await expect.poll(async () => (await styles()).map((s) => s.strokeWidth)).toEqual([1, 1, 1]);
  // the fill only goes to the shapes; the arrow has none
  await expect
    .poll(async () => (await styles()).map((s) => s.backgroundColor))
    .toEqual(["#fff1a8", "#fff1a8", "transparent"]);

  await test.step("a setting the selected shapes do not agree on shows nothing as chosen", async () => {
    await page.mouse.click(150, 250); // just the rectangle
    await button("stroke-swatch-#e03131").click();
    await expect(button("stroke-swatch-#e03131")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Control+a");
    await expect(button("stroke-swatch-#e03131")).toHaveAttribute("aria-pressed", "false");
    await expect(button("stroke-swatch-#2f9e44")).toHaveAttribute("aria-pressed", "false");
    await expect(button("stroke-hex")).toHaveValue("");
    // but all of them have the same width, so that one is shown
    await expect(button("option-strokeWidth-1")).toHaveAttribute("aria-pressed", "true");
  });

  await test.step("one undo takes back the change for all of them", async () => {
    await button("option-roughness-0").click();
    await expect.poll(async () => (await styles()).map((s) => s.roughness)).toEqual([0, 0, 0]);
    await page.keyboard.press("Control+z");
    await expect.poll(async () => (await styles()).map((s) => s.roughness)).toEqual([1, 1, 1]);
  });

  await test.step("lines and arrows get no fill or edge controls", async () => {
    await page.mouse.click(300, 400); // the arrow
    await expect(button("stroke-hex")).toBeVisible();
    await expect(button("background-hex")).toBeHidden();
    await expect(button("option-edges-sharp")).toBeHidden();
    await expect(button("option-fontSize-28")).toBeHidden();
  });
});

test("new shapes start with the style that was used last", async ({ page }) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  const all = () => readElements(canvas);
  const button = (name: string) => page.getByTestId(name);

  await expect(canvas).toHaveAttribute("data-elements", "[]");

  await test.step("choosing a style before drawing, with the tool picked and nothing selected", async () => {
    await page.keyboard.press("2");
    await expect(page.getByTestId("properties-panel")).toBeVisible();
    await button("stroke-swatch-#1971c2").click();
    await button("background-swatch-#ffc9de").click();
    await button("option-strokeWidth-4").click();
    await drag(page, [150, 150], [300, 250]);
    await expect
      .poll(async () => (await all())[0]?.style)
      .toMatchObject({ strokeColor: "#1971c2", backgroundColor: "#ffc9de", strokeWidth: 4 });
  });

  await test.step("changing a shape's style also becomes the style of the next one", async () => {
    await button("stroke-swatch-#c2255c").click(); // the new rectangle is still selected
    await page.keyboard.press("4");
    await drag(page, [400, 150], [550, 250]);
    await expect
      .poll(async () => (await all())[1]?.style)
      .toMatchObject({ strokeColor: "#c2255c", backgroundColor: "#ffc9de", strokeWidth: 4 });
    // the ellipse has no edges setting, so only what it uses was taken over
    expect((await all())[1].style.edges).toBe("sharp");
  });

  await test.step("arrows and pen strokes only take what they use", async () => {
    await page.keyboard.press("5");
    await drag(page, [150, 400], [400, 400]);
    await expect
      .poll(async () => (await all())[2]?.style)
      .toMatchObject({ strokeColor: "#c2255c", strokeWidth: 4, backgroundColor: "transparent" });
  });

  await test.step("text takes the colour, font size and font", async () => {
    await page.keyboard.press("8");
    await button("option-fontSize-36").click();
    await button("option-fontFamily-mono").click();
    await page.mouse.click(450, 450);
    await page.keyboard.type("hi");
    await page.keyboard.press("Escape");
    await expect
      .poll(async () => (await all()).find((el) => el.type === "text")?.style)
      .toMatchObject({ strokeColor: "#c2255c", fontSize: 36, fontFamily: "mono" });
    const text = (await all()).find((el) => el.type === "text")!;
    expect(text.height).toBeCloseTo(36 * 1.25, 5);
  });
});

test("changes the font size and family of a text", async ({ page }) => {
  await page.goto("/board");
  const canvas = page.getByTestId("board-canvas");
  const text = async () => (await readElements(canvas)).find((el) => el.type === "text")!;
  const button = (name: string) => page.getByTestId(name);

  await expect(canvas).toHaveAttribute("data-elements", "[]");
  await page.keyboard.press("8");
  await page.mouse.click(300, 300);
  await page.keyboard.type("Hello world");
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await text())?.text).toBe("Hello world");
  const before = await text();

  await button("option-fontSize-36").click();
  await expect.poll(async () => (await text()).style.fontSize).toBe(36);
  const bigger = await text();
  expect(bigger.height).toBeCloseTo(36 * 1.25, 5);
  expect(bigger.width).toBeGreaterThan(before.width * 1.5); // the box fits the bigger words

  await button("option-fontFamily-mono").click();
  await expect.poll(async () => (await text()).style.fontFamily).toBe("mono");
  // a text has no fill, edges or line style
  await expect(button("background-hex")).toBeHidden();
  await expect(button("option-edges-sharp")).toBeHidden();
  await expect(button("option-strokeStyle-dashed")).toBeHidden();
  await expect(button("option-fontSize-36")).toHaveAttribute("aria-pressed", "true");

  await page.keyboard.press("Control+z");
  await expect.poll(async () => (await text()).style.fontFamily).toBe("hand");
});

import { expect, test, type Page } from "@playwright/test";
import { createUser, signInAs } from "./support/accounts";
import { reachConsent } from "./support/consent";

// A contrast audit of what is really on the screen (Phase 18). For every piece of visible text it works out the
// colour the browser draws it in and the colour of whatever is behind it (layers that are partly see-through are mixed
// down to one colour), and checks the WCAG ratio: 4.5 for normal text, 3 for large text. The unit tests already check
// the colour tokens; this checks that the pages really use them in readable pairs, in both themes.

interface Failure {
  text: string;
  ratio: number;
  text_colour: string;
  behind: string;
  size: number;
  where: string;
}

/** Runs in the page. Returns the texts that are too faint to read. */
async function faintTexts(page: Page): Promise<Failure[]> {
  return page.evaluate(() => {
    const scratch = document.createElement("canvas");
    scratch.width = scratch.height = 1;
    const paint = scratch.getContext("2d", { willReadFrequently: true })!;
    type Colour = [number, number, number, number];
    const known = new Map<string, Colour>();
    /** Any CSS colour (rgb, oklch, color(), ...) as red, green, blue (0-255) and alpha (0-1). */
    const colourOf = (css: string): Colour => {
      let colour = known.get(css);
      if (!colour) {
        paint.clearRect(0, 0, 1, 1);
        paint.fillStyle = css;
        paint.fillRect(0, 0, 1, 1);
        const d = paint.getImageData(0, 0, 1, 1).data;
        colour = [d[0], d[1], d[2], d[3] / 255];
        known.set(css, colour);
      }
      return colour;
    };
    const over = (top: Colour, below: Colour): Colour => {
      const a = top[3];
      return [
        top[0] * a + below[0] * (1 - a),
        top[1] * a + below[1] * (1 - a),
        top[2] * a + below[2] * (1 - a),
        1,
      ];
    };
    const light = (c: Colour) => {
      const [r, g, b] = c.slice(0, 3).map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: Colour, b: Colour) => {
      const [x, y] = [light(a), light(b)];
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    };
    const hex = (c: Colour) =>
      "#" +
      c
        .slice(0, 3)
        .map((v) => Math.round(v).toString(16).padStart(2, "0"))
        .join("");

    /** What is behind an element: its own background and its parents', mixed down from the first solid one. */
    const behind = (el: Element): Colour => {
      const layers: Colour[] = [];
      for (let node: Element | null = el; node; node = node.parentElement) {
        const c = colourOf(getComputedStyle(node).backgroundColor);
        if (c[3] > 0) layers.push(c);
        if (c[3] >= 0.999) break;
      }
      let result: Colour = [255, 255, 255, 1];
      for (let i = layers.length - 1; i >= 0; i--) result = over(layers[i], result);
      return result;
    };
    const opacityOf = (el: Element) => {
      let value = 1;
      for (let node: Element | null = el; node; node = node.parentElement) {
        value *= Number(getComputedStyle(node).opacity);
      }
      return value;
    };

    const skip = 'canvas, svg, script, style, noscript, nextjs-portal, [aria-hidden="true"]';
    const failures: Failure[] = [];
    const seen = new Set<string>();
    for (const el of document.body.querySelectorAll("*")) {
      // the words of something switched off (a disabled button, or the label of a disabled option) are exempt
      if (
        el.closest(skip) ||
        el.closest(":disabled") ||
        el.closest("label")?.querySelector(":disabled")
      )
        continue;
      const own = [...el.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => (node.textContent ?? "").trim())
        .join(" ")
        .trim();
      if (own === "") continue;
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (rect.width <= 2 || rect.height <= 2 || style.visibility === "hidden") continue;

      const background = behind(el);
      const ink = colourOf(style.color);
      const shown = over([ink[0], ink[1], ink[2], ink[3] * opacityOf(el)], background);
      const size = Number.parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      const needed = large ? 3 : 4.5;
      const got = ratio(shown, background);
      if (got + 0.005 >= needed) continue;

      const key = `${own}|${hex(shown)}|${hex(background)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      failures.push({
        text: own.slice(0, 40),
        ratio: Math.round(got * 100) / 100,
        text_colour: hex(shown),
        behind: hex(background),
        size,
        where:
          el.closest("[data-testid]")?.getAttribute("data-testid") ??
          `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)}`,
      });
    }
    return failures.slice(0, 30);
  });
}

async function openBoard(page: Page) {
  await page.goto("/board?devtools=off");
  await expect(page.getByTestId("board-canvas")).toHaveAttribute("data-elements", "[]");
}

const SCENES: { name: string; show: (page: Page) => Promise<void> }[] = [
  { name: "the landing page", show: (page) => page.goto("/").then(() => undefined) },
  { name: "the privacy page", show: (page) => page.goto("/privacy").then(() => undefined) },
  {
    name: "the board with the style panel",
    show: async (page) => {
      await openBoard(page);
      await page.getByTestId("tool-rectangle").click();
      await page.mouse.move(400, 300);
      await page.mouse.down();
      await page.mouse.move(560, 400, { steps: 6 });
      await page.mouse.up();
      await expect(page.getByTestId("properties-panel")).toBeVisible();
    },
  },
  {
    name: "the board with a note chosen",
    show: async (page) => {
      await openBoard(page);
      await page.getByTestId("tool-note").click();
      await page.mouse.click(600, 400);
      await page.keyboard.type("A note to read");
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("properties-panel")).toBeVisible();
    },
  },
  {
    name: "the menu",
    show: async (page) => {
      await openBoard(page);
      await page.getByTestId("menu-button").click();
      await expect(page.getByTestId("menu")).toBeVisible();
    },
  },
  {
    name: "the keyboard shortcuts",
    show: async (page) => {
      await openBoard(page);
      await page.getByTestId("menu-button").click();
      await page.getByTestId("menu-shortcuts").click();
      await expect(page.getByTestId("shortcuts-dialog")).toBeVisible();
    },
  },
  {
    name: "the diagram to code panel",
    show: async (page) => {
      await openBoard(page);
      await page.getByTestId("code-button").click();
      await expect(page.getByTestId("code-panel")).toBeVisible();
    },
  },
  {
    name: "the interview start screen",
    show: async (page) => {
      await openBoard(page);
      await page.getByTestId("interview-button").click();
      await expect(page.getByTestId("interview-start")).toBeVisible();
    },
  },
  {
    name: "the running interview panel",
    show: async (page) => {
      await openBoard(page);
      await page.getByTestId("interview-button").click();
      await page.getByTestId("interview-start").click();
      await expect(page.getByTestId("interview-panel")).toBeVisible();
    },
  },
  {
    name: "the export dialog",
    show: async (page) => {
      await openBoard(page);
      await page.getByTestId("menu-button").click();
      await page.getByTestId("menu-export").click();
      await expect(page.getByRole("dialog")).toBeVisible();
    },
  },
  {
    name: "the branches menu",
    show: async (page) => {
      await openBoard(page);
      await page.getByTestId("branch-button").click();
      await expect(page.getByTestId("branch-menu")).toBeVisible();
    },
  },
  { name: "my boards (signed out)", show: (page) => page.goto("/boards").then(() => undefined) },
  {
    name: "my boards (signed in, no boards)",
    show: async (page) => {
      await signInAs(page.context(), await createUser("Ada Lovelace"));
      await page.goto("/boards");
      await expect(page.getByTestId("no-boards")).toBeVisible();
    },
  },
  {
    name: "my boards (signed in, with a board)",
    show: async (page) => {
      await signInAs(page.context(), await createUser("Grace Hopper"));
      await page.goto("/boards");
      await page.getByTestId("new-board").click();
      await expect(page).toHaveURL(/\/boards\/[0-9a-f-]{36}/);
      await page.goto("/boards");
      await expect(page.getByTestId("board-card")).toHaveCount(1);
    },
  },
  {
    name: "my interviews (signed out)",
    show: (page) => page.goto("/interviews").then(() => undefined),
  },
  {
    name: "the connector's Allow page",
    show: (page) => reachConsent(page, "Ada Contrast"),
  },
];

for (const scheme of ["light", "dark"] as const) {
  test.describe(`${scheme} theme`, () => {
    test.use({ colorScheme: scheme, viewport: { width: 1280, height: 800 } });

    for (const scene of SCENES) {
      test(`${scene.name}: all the text is readable`, async ({ page }) => {
        await scene.show(page);
        await page.waitForLoadState("networkidle");
        await expect(page.locator("html")).toHaveClass(scheme === "dark" ? /dark/ : /^(?!.*dark)/);
        expect(await faintTexts(page)).toEqual([]);
      });
    }
  });
}

import type { BrowserContext, Page } from "@playwright/test";

// The screen-size checks (e2e/screens.spec.ts): which screens, which things to open on the board, and what has to be true
// of each of them on every screen.

/** Phones (upright and on their side), tablets, laptops and a big monitor. */
export const SIZES: { name: string; width: number; height: number }[] = [
  { name: "small phone", width: 320, height: 568 },
  { name: "common phone", width: 360, height: 640 },
  { name: "tall phone", width: 390, height: 844 },
  { name: "big phone", width: 430, height: 932 },
  { name: "phone on its side", width: 667, height: 375 },
  { name: "big phone on its side", width: 844, height: 390 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "tablet on its side", width: 1024, height: 768 },
  { name: "small laptop", width: 1280, height: 720 },
  { name: "laptop", width: 1440, height: 900 },
  { name: "desktop monitor", width: 1920, height: 1080 },
];

/** Everything fixed on top of the board that a person has to be able to reach: the tools, the top buttons, the bottom buttons. */
const CHROME = [
  "menu-button",
  "theme-toggle",
  "code-button",
  "branch-button",
  "interview-button",
  "interview-timer",
  "style-toggle",
  "connection-status",
  "leave-room",
  "share-button",
  "sign-in-link",
  "back-to-boards",
  "saved-board-name",
  "my-role",
  "share-board",
  "leave-board",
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
  "redo-button",
  "zoom-indicator",
  "help-button",
];

export type Kind = "none" | "side" | "menu" | "dialog";

export interface BoardState {
  name: string;
  /** What to measure once it is open: a CSS selector, and what sort of thing it is. */
  panel: string;
  kind: Kind;
  open: (page: Page) => Promise<void>;
}

async function drawBox(page: Page) {
  const size = page.viewportSize()!;
  await page.getByTestId("tool-rectangle").click();
  const x = size.width * 0.35;
  const y = size.height * 0.5;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 90, y + 60, { steps: 5 });
  await page.mouse.up();
}

/** A practice interview that is running, so its panel is open (menus must still open on top of it). */
async function runInterview(page: Page) {
  await page.getByTestId("interview-button").click();
  await page.getByTestId("interview-start").click();
  await page.getByTestId("interview-panel").waitFor();
}

export const STATES: BoardState[] = [
  { name: "the empty board", panel: "", kind: "none", open: async () => {} },
  {
    name: "a shape selected, with the style panel",
    panel: '[data-testid="properties-panel"]',
    kind: "side",
    open: async (page) => {
      await drawBox(page);
      // on a phone the panel stays shut until the Style button is pressed
      if (page.viewportSize()!.width < 640) await page.getByTestId("style-toggle").click();
      await page.getByTestId("properties-panel").waitFor({ state: "visible" });
    },
  },
  {
    name: "the diagram to code panel",
    panel: '[data-testid="code-panel"]',
    kind: "side",
    open: async (page) => void (await page.getByTestId("code-button").click()),
  },
  {
    name: "the practice interview panel",
    panel: '[data-testid="interview-panel"]',
    kind: "side",
    open: runInterview,
  },
  {
    name: "the menu, with an interview panel open",
    panel: '[data-testid="menu"]',
    kind: "menu",
    open: async (page) => {
      await runInterview(page);
      await page.getByTestId("menu-button").click();
    },
  },
  {
    name: "the branches menu, with an interview panel open",
    panel: '[data-testid="branch-menu"]',
    kind: "menu",
    open: async (page) => {
      await runInterview(page);
      await page.getByTestId("branch-button").click();
    },
  },
  {
    name: "the interview start dialog",
    panel: '[data-testid="interview-start-dialog"]',
    kind: "dialog",
    open: async (page) => void (await page.getByTestId("interview-button").click()),
  },
  {
    name: "the export dialog",
    panel: '[role="dialog"]',
    kind: "dialog",
    open: async (page) => {
      await page.getByTestId("menu-button").click();
      await page.getByTestId("menu-export").click();
    },
  },
  {
    name: "the keyboard shortcuts dialog",
    panel: '[data-testid="shortcuts-dialog"]',
    kind: "dialog",
    open: async (page) => {
      await page.getByTestId("menu-button").click();
      await page.getByTestId("menu-shortcuts").click();
    },
  },
  {
    name: "the board after Share (people, connection and Leave join the top row)",
    panel: "",
    kind: "none",
    open: async (page) => {
      await page.getByTestId("share-button").click();
      await page.getByTestId("connection-status").waitFor();
    },
  },
];

/** A page that starts with nothing remembered (a practice interview from an earlier state would come back otherwise). */
export async function openBoard(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("screens-fresh")) {
      localStorage.clear();
      sessionStorage.setItem("screens-fresh", "1");
    }
  });
  await page.goto("/board?devtools=off");
  await page.getByTestId("board-canvas").waitFor();
  await page.waitForTimeout(250);
  return page;
}

/** Runs in the page: the things that are wrong with what is on screen, in words. */
export function inspect(page: Page, state: Pick<BoardState, "panel" | "kind">): Promise<string[]> {
  return page.evaluate(
    ({ chrome, panelSelector, kind }) => {
      const W = window.innerWidth;
      const H = window.innerHeight;
      const root = document.documentElement;
      const problems: string[] = [];
      if (root.scrollWidth > W + 1)
        problems.push(`the page scrolls sideways (${root.scrollWidth} > ${W})`);
      if (root.scrollHeight > H + 1)
        problems.push(`the page scrolls down (${root.scrollHeight} > ${H})`);

      const hit = (a: DOMRect, b: DOMRect) =>
        !(
          a.right <= b.left + 0.5 ||
          b.right <= a.left + 0.5 ||
          a.bottom <= b.top + 0.5 ||
          b.bottom <= a.top + 0.5
        );
      const inside = (r: DOMRect) =>
        r.left >= -0.5 && r.top >= -0.5 && r.right <= W + 0.5 && r.bottom <= H + 0.5;
      const where = (r: DOMRect) =>
        `${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)} on a ${W}x${H} screen`;

      const boxes: { id: string; r: DOMRect }[] = [];
      for (const id of chrome) {
        const el = document.querySelector(`[data-testid="${id}"]`);
        if (!el || getComputedStyle(el).visibility === "hidden") continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        boxes.push({ id, r });
        if (!inside(r)) problems.push(`${id} is cut off by the screen (${where(r)})`);
      }
      if (kind !== "dialog") {
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++)
            if (hit(boxes[i].r, boxes[j].r))
              problems.push(`${boxes[i].id} and ${boxes[j].id} overlap`);
      }
      if (kind === "none") {
        for (const { id, r } of boxes) {
          const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          // the round "N" badge of Next.js's development mode is not in the real site
          if (at?.closest("nextjs-portal")) continue;
          const top = at?.closest("[data-testid]")?.getAttribute("data-testid");
          if (top !== id) problems.push(`${id} is covered by ${top}`);
        }
      }

      if (!panelSelector) return problems;
      const panel = document.querySelector(panelSelector);
      if (!panel) return [...problems, `${panelSelector} is not on the screen`];
      const r = panel.getBoundingClientRect();
      if (!inside(r)) {
        // a dialog taller than the screen is fine when it scrolls
        let scrolls = false;
        for (let n: Element | null = panel; n && n !== document.body; n = n.parentElement) {
          const overflow = getComputedStyle(n).overflowY;
          if ((overflow === "auto" || overflow === "scroll") && n.scrollHeight > n.clientHeight)
            scrolls = true;
        }
        if (kind !== "dialog" || r.left < -0.5 || r.right > W + 0.5 || !scrolls)
          problems.push(`${kind} ${panelSelector} is cut off by the screen (${where(r)})`);
      }
      if (kind === "side") {
        if (H >= 360 && r.height < 150)
          problems.push(`the panel is only ${Math.round(r.height)} px tall`);
        for (const b of boxes) if (hit(r, b.r)) problems.push(`the panel covers ${b.id}`);
      }
      if (kind === "menu") {
        for (const item of panel.querySelectorAll('[role^="menuitem"]')) {
          const ir = item.getBoundingClientRect();
          if (ir.width === 0) continue;
          const top = document.elementFromPoint(ir.left + ir.width / 2, ir.top + ir.height / 2);
          if (!top || !panel.contains(top))
            problems.push(
              `the menu item "${(item.textContent ?? "").trim().slice(0, 20)}" is covered or off screen`,
            );
        }
      }
      return problems;
    },
    { chrome: CHROME, panelSelector: state.panel, kind: state.kind },
  );
}

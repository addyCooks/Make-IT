import type { Page } from "@playwright/test";

/** What reaches past the sides of the screen: the page itself, or a visible control that is not inside something that scrolls. */
export async function stickingOut(page: Page, width: number): Promise<string[]> {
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

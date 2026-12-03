import { expect, test } from "@playwright/test";
import { createUser, signInAs } from "./support/accounts";
import { stickingOut } from "./support/layout";
import { inspect, openBoard, SIZES, STATES } from "./support/screens";

// The whole app on many screens (after Phase 20): phones upright and on their side, tablets, laptops and a big monitor.
// On every one of them, everything on the board has to be on the screen, nothing may cover the drawing tools, a menu
// opens on top of any panel, and the landing page's top bar and sections fit. e2e/phone.spec.ts goes deeper on
// the very narrow phones, e2e/touch.spec.ts on touch.

for (const size of SIZES) {
  test.describe(`${size.name} (${size.width} x ${size.height})`, () => {
    const touch = Math.min(size.width, size.height) <= 820;
    test.use({
      viewport: { width: size.width, height: size.height },
      hasTouch: touch,
      isMobile: touch,
      // something that cannot be pressed on this screen is a finding to report, not a reason to wait for 30 seconds
      actionTimeout: 6_000,
    });

    test("the board: every panel, menu and dialog fits, and nothing covers the tools", async ({
      context,
    }) => {
      test.setTimeout(180_000);
      const problems: string[] = [];
      for (const state of STATES) {
        const page = await openBoard(context);
        try {
          await state.open(page);
          await page.waitForTimeout(300);
          for (const problem of await inspect(page, state)) {
            problems.push(`${state.name}: ${problem}`);
          }
        } catch (error) {
          problems.push(`${state.name}: could not be opened (${String(error).split("\n")[0]})`);
        }
        await page.close();
      }
      expect(problems).toEqual([]);
    });

    test("the landing page: the top bar and every section fit", async ({ page }) => {
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      const problems = await stickingOut(page, size.width);
      // the top bar's links and buttons sit inside it and do not overlap one another
      problems.push(
        ...(await page.evaluate(() => {
          const out: string[] = [];
          const bar = document.querySelector('nav[aria-label="Main"]')!;
          const barBox = bar.getBoundingClientRect();
          const items = [...bar.querySelectorAll("a, button")]
            .map((el) => ({ el, r: el.getBoundingClientRect() }))
            .filter(({ r }) => r.width > 0 && r.height > 0);
          for (const { el, r } of items) {
            if (r.left < barBox.left - 0.5 || r.right > barBox.right + 0.5) {
              out.push(`"${(el.textContent ?? "").trim()}" sticks out of the top bar`);
            }
          }
          for (let i = 0; i < items.length; i++)
            for (let j = i + 1; j < items.length; j++) {
              const a = items[i].r;
              const b = items[j].r;
              if (!(
                a.right <= b.left + 0.5 ||
                b.right <= a.left + 0.5 ||
                a.bottom <= b.top + 0.5 ||
                b.bottom <= a.top + 0.5
              )) {
                out.push(
                  `"${(items[i].el.textContent ?? "").trim()}" and "${(items[j].el.textContent ?? "").trim()}" overlap in the top bar`,
                );
              }
            }
          return out;
        })),
      );
      expect(problems).toEqual([]);
    });

    test("a saved board: the bar along the top fits", async ({ context }) => {
      test.setTimeout(120_000); // the first visit to each page waits for the development server to build it
      const page = await context.newPage();
      await signInAs(context, await createUser(`Screens ${size.width}`));
      await page.goto("/boards");
      await page.getByTestId("new-board").click();
      await expect(page).toHaveURL(/\/boards\/[0-9a-f-]{36}/, { timeout: 60_000 });
      await page.goto(`${page.url()}?devtools=off`); // the test panel of development mode is not in the real site
      await expect(page.getByTestId("board-canvas")).toBeVisible();
      await page.waitForTimeout(400);
      expect([
        ...(await inspect(page, { panel: "", kind: "none" })),
        ...(await stickingOut(page, size.width)),
      ]).toEqual([]);
    });
  });
}

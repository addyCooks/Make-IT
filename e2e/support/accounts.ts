import type { BrowserContext, Page } from "@playwright/test";

/** The pretend Supabase the tests run against (see dev-backend/). */
export const FAKE_SUPABASE = "http://localhost:54399";
/** Where the sync server of the tests listens (see playwright.config.ts). */
export const SYNC = "ws://localhost:4455";

export interface TestUser {
  id: string;
  name: string;
  token: string;
  /** What supabase-js keeps in the browser while somebody is signed in. */
  session: unknown;
}

/** Makes a person with an account, like signing up with GitHub. */
export async function createUser(name: string): Promise<TestUser> {
  const response = await fetch(`${FAKE_SUPABASE}/__test/user`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!response.ok) throw new Error(`could not make a test user: ${response.status}`);
  return (await response.json()) as TestUser;
}

/** Signs a browser in as this person before any page loads (the same state a finished login leaves behind). */
export async function signInAs(context: BrowserContext, user: TestUser): Promise<void> {
  await context.addInitScript(
    ({ session }) => {
      window.localStorage.setItem("sb-localhost-auth-token", JSON.stringify(session));
    },
    { session: user.session },
  );
}

/** What the pretend Supabase has saved of a board (the drawing, as the sync server wrote it). */
export async function savedState(
  boardId: string,
): Promise<{ bytes: number; updatedAt: string | null }> {
  const response = await fetch(`${FAKE_SUPABASE}/__test/board/${boardId}`);
  if (!response.ok) throw new Error(`no such board: ${response.status}`);
  return (await response.json()) as { bytes: number; updatedAt: string | null };
}

/** The id of the saved board that this page shows (from its address). */
export function boardIdOf(page: Page): string {
  const match = /\/boards\/([0-9a-f-]{36})/.exec(page.url());
  if (!match) throw new Error(`not on a saved board: ${page.url()}`);
  return match[1];
}

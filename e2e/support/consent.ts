import { createHash, randomBytes } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { FAKE_SUPABASE } from "./accounts";

/** Where a coding agent on the same computer listens for the answer (nothing listens: the pages never go there in these tests). */
const LOOPBACK = "http://127.0.0.1:39117/callback";
const b64url = (buffer: Buffer) => buffer.toString("base64url");

interface ServerMetadata {
  authorization_endpoint: string;
  registration_endpoint: string;
}

/**
 * Takes this page to the connector's "Allow" screen the way a real app does: the app registers itself with the pretend OAuth
 * server, sends the person to its sign-in address, they sign in (with the pretend GitHub page) and land on the consent page.
 */
export async function reachConsent(page: Page, person = "Ada Lovelace", appName = "Claude Code") {
  const metadata = (await (
    await fetch(`${FAKE_SUPABASE}/.well-known/oauth-authorization-server/auth/v1`)
  ).json()) as ServerMetadata;
  const registered = await fetch(metadata.registration_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: appName,
      redirect_uris: [LOOPBACK],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    }),
  });
  const clientId = ((await registered.json()) as { client_id: string }).client_id;
  const challenge = b64url(
    createHash("sha256")
      .update(b64url(randomBytes(32)))
      .digest(),
  );
  const address = new URL(metadata.authorization_endpoint);
  address.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: LOOPBACK,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: "look",
    scope: "email",
  }).toString();

  await page.goto(address.toString());
  await expect(page.getByTestId("sign-in-panel")).toBeVisible();
  await page.getByTestId("sign-in-github").click();
  await page.getByTestId("provider-name").fill(person);
  await page.getByTestId("provider-continue").click();
  await expect(page.getByTestId("consent")).toBeVisible();
}

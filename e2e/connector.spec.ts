import { createHash, randomBytes } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { expect, test, type Browser } from "@playwright/test";
import { FAKE_SUPABASE, createUser, savedState, signInAs, type TestUser } from "./support/accounts";

// The whole connector, end to end: an app (Claude, a coding agent) finds out how to sign in, is registered, sends a
// person to the consent page of the real website, gets a login, and uses the real MCP endpoint, which reads and changes
// the person's saved boards through the real sync server and the pretend Supabase. Only Supabase's OAuth server is
// pretend (dev-backend/fakeOAuth.mjs); the real one has to be tried once by whoever sets the project up.

/** Where a coding agent on the same computer listens for the answer. Nothing listens here: the test reads the redirect. */
const LOOPBACK = "http://127.0.0.1:39117/callback";
const ANON_KEY = "fake-anon-key";
const b64url = (buffer: Buffer) => buffer.toString("base64url");
const say = (result: unknown) => (result as { content: { text: string }[] }).content[0].text;

interface ServerMetadata {
  authorization_endpoint: string;
  token_endpoint: string;
  registration_endpoint: string;
  code_challenge_methods_supported: string[];
}

async function serverMetadata(): Promise<ServerMetadata> {
  const response = await fetch(`${FAKE_SUPABASE}/.well-known/oauth-authorization-server/auth/v1`);
  expect(response.status).toBe(200);
  return (await response.json()) as ServerMetadata;
}

/** What an app does first: registers itself (dynamic client registration) and gets an id. */
async function register(metadata: ServerMetadata, name = "Claude Code"): Promise<string> {
  const response = await fetch(metadata.registration_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: name,
      redirect_uris: [LOOPBACK],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    }),
  });
  expect(response.status).toBe(201);
  return ((await response.json()) as { client_id: string }).client_id;
}

function pkce() {
  const verifier = b64url(randomBytes(32));
  return { verifier, challenge: b64url(createHash("sha256").update(verifier).digest()) };
}

function authorizeAddress(
  metadata: ServerMetadata,
  clientId: string,
  challenge: string,
  state: string,
) {
  const address = new URL(metadata.authorization_endpoint);
  address.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: LOOPBACK,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state,
    scope: "email",
  }).toString();
  return address.toString();
}

/** The person's side: opens the app's request in their browser, signed in, and allows or denies it. Gives the address they are sent back to. */
async function decide(
  browser: Browser,
  user: TestUser | null,
  address: string,
  choice: "allow" | "deny",
) {
  const context = await browser.newContext();
  if (user) await signInAs(context, user);
  const page = await context.newPage();
  // nothing listens at the app's address: the redirect itself is what the person's browser hands to the app
  let arrived: (address: string) => void = () => {};
  const redirect = new Promise<string>((resolve) => (arrived = resolve));
  await page.route(`${LOOPBACK}**`, (route) => {
    arrived(route.request().url());
    return route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<p>You can close this window.</p>",
    });
  });
  await page.goto(address);
  await expect(page.getByTestId("consent")).toBeVisible();
  await page.getByTestId(choice === "allow" ? "consent-allow" : "consent-deny").click();
  const back = new URL(await redirect);
  await context.close();
  return back;
}

interface Login {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

async function exchange(metadata: ServerMetadata, body: Record<string, string>): Promise<Response> {
  return fetch(metadata.token_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
  });
}

/** The whole sign-in of an app for a person, as Claude would do it. */
async function signInApp(browser: Browser, user: TestUser, appName = "Claude Code") {
  const metadata = await serverMetadata();
  const clientId = await register(metadata, appName);
  const { verifier, challenge } = pkce();
  const back = await decide(
    browser,
    user,
    authorizeAddress(metadata, clientId, challenge, "state-1"),
    "allow",
  );
  expect(back.searchParams.get("state")).toBe("state-1");
  const code = back.searchParams.get("code");
  expect(code).toBeTruthy();
  const response = await exchange(metadata, {
    grant_type: "authorization_code",
    code: code!,
    code_verifier: verifier,
    redirect_uri: LOOPBACK,
    client_id: clientId,
  });
  expect(response.status).toBe(200);
  return { metadata, clientId, login: (await response.json()) as Login };
}

async function connectAgent(baseURL: string, token: string) {
  const transport = new StreamableHTTPClientTransport(new URL(`${baseURL}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  const client = new Client({ name: "e2e-agent", version: "1.0.0" });
  await client.connect(transport);
  return client;
}

const rest = (token: string, path: string, init: RequestInit = {}) =>
  fetch(`${FAKE_SUPABASE}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...init.headers,
    },
  });

test.describe("finding out how to sign in", () => {
  test("a client that knows only the address learns where to sign in", async ({
    request,
    baseURL,
  }) => {
    const mcp = await request.post(`${baseURL}/mcp`, {
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      data: { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
    });
    expect(mcp.status()).toBe(401);
    expect(mcp.headers()["www-authenticate"]).toContain(
      `resource_metadata="${baseURL}/.well-known/oauth-protected-resource/mcp"`,
    );

    const resource = await (
      await request.get(`${baseURL}/.well-known/oauth-protected-resource/mcp`)
    ).json();
    expect(resource.resource).toBe(`${baseURL}/mcp`);
    expect(resource.authorization_servers).toEqual([`${FAKE_SUPABASE}/auth/v1`]);

    const metadata = await serverMetadata();
    expect(metadata.code_challenge_methods_supported).toContain("S256");
    expect(metadata.registration_endpoint).toBeTruthy();
  });
});

test.describe("an app that a person allowed", () => {
  test("works on the person's saved boards, and what it draws opens in Make IT", async ({
    browser,
    baseURL,
  }) => {
    const ann = await createUser("Ann Connector");
    const { login } = await signInApp(browser, ann);
    expect(login.token_type.toLowerCase()).toBe("bearer");
    const agent = await connectAgent(baseURL!, login.access_token);

    expect((await agent.listTools()).tools).toHaveLength(10);
    expect(say(await agent.callTool({ name: "list_boards", arguments: {} }))).toMatch(
      /no boards yet/,
    );

    const made = say(
      await agent.callTool({
        name: "create_board",
        arguments: {
          name: "Connector board",
          nodes: [
            { id: "web", label: "Web app" },
            { id: "api", label: "API", kind: "ellipse" },
          ],
          edges: [{ from: "web", to: "api", label: "HTTPS" }],
        },
      }),
    );
    const boardId = /\/boards\/([0-9a-f-]{36})/.exec(made)?.[1];
    expect(boardId, made).toBeTruthy();

    expect(say(await agent.callTool({ name: "list_boards", arguments: {} }))).toContain(
      "Connector board (owner)",
    );
    const described = say(
      await agent.callTool({ name: "describe_board", arguments: { board: "connector board" } }),
    );
    expect(described).toContain("2 components, 1 connection");

    const added = say(
      await agent.callTool({
        name: "add_nodes",
        arguments: {
          board: "Connector board",
          nodes: [{ id: "db", label: "Database", kind: "diamond" }],
          edges: [{ from: "api", to: "db" }],
        },
      }),
    );
    expect(added).toMatch(/Added 1 node and 1 edge to Connector board/);
    await agent.callTool({
      name: "update_node",
      arguments: { board: boardId!, id: "api", label: "Orders API" },
    });

    // the sync server saved it for the next time the board is opened
    await expect
      .poll(async () => (await savedState(boardId!)).bytes, { timeout: 15_000 })
      .toBeGreaterThan(0);

    // and the person sees it in Make IT, with the words the agent gave
    const context = await browser.newContext();
    await signInAs(context, ann);
    const page = await context.newPage();
    await page.goto(`/boards/${boardId}`);
    // 3 shapes, their 3 labels, 2 arrows and the words on one arrow
    await expect(page.getByTestId("board-canvas")).toHaveAttribute("data-element-count", "9");
    await agent.close();
    await context.close();
  });

  test("keeps to what the consent page promised: it can not delete, invite or read interviews", async ({
    browser,
    baseURL,
  }) => {
    const ann = await createUser("Ann Limits");
    const { login } = await signInApp(browser, ann);
    const agent = await connectAgent(baseURL!, login.access_token);
    const made = say(
      await agent.callTool({
        name: "create_board",
        arguments: { name: "Keep me", nodes: [{ id: "a", label: "A" }] },
      }),
    );
    const boardId = /\/boards\/([0-9a-f-]{36})/.exec(made)![1];

    // with the same login, straight at the database
    expect(
      await (
        await rest(login.access_token, `boards?id=eq.${boardId}`, { method: "DELETE" })
      ).json(),
    ).toEqual([]);
    expect(
      await (
        await rest(login.access_token, `boards?id=eq.${boardId}`, {
          method: "PATCH",
          body: JSON.stringify({ name: "Gone" }),
        })
      ).json(),
    ).toEqual([]);
    const invite = await rest(login.access_token, "board_invites", {
      method: "POST",
      body: JSON.stringify({
        board_id: boardId,
        role: "editor",
        token_hash: "x".repeat(64),
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      }),
    });
    expect(invite.ok).toBe(false);
    expect(await (await rest(login.access_token, "interviews")).json()).toEqual([]);

    // the board is untouched, for the website's own login of the same person
    const still = await (await rest(ann.token, `boards?id=eq.${boardId}&select=name`)).json();
    expect(still).toEqual([{ name: "Keep me" }]);
    await agent.close();
  });

  test("can not reach another person's boards, whatever it asks for", async ({
    browser,
    baseURL,
  }) => {
    const ann = await createUser("Ann Private");
    const bob = await createUser("Bob Other");
    const annApp = await signInApp(browser, ann);
    const annAgent = await connectAgent(baseURL!, annApp.login.access_token);
    const made = say(
      await annAgent.callTool({
        name: "create_board",
        arguments: { name: "Ann secret", nodes: [{ id: "a", label: "Secret" }] },
      }),
    );
    const boardId = /\/boards\/([0-9a-f-]{36})/.exec(made)![1];

    const bobApp = await signInApp(browser, bob, "Another app");
    const bobAgent = await connectAgent(baseURL!, bobApp.login.access_token);
    expect(say(await bobAgent.callTool({ name: "list_boards", arguments: {} }))).toMatch(
      /no boards yet/,
    );
    for (const board of [boardId, "Ann secret"]) {
      const result = await bobAgent.callTool({ name: "describe_board", arguments: { board } });
      expect(result.isError).toBe(true);
      expect(say(result)).not.toContain("Secret");
    }
    const write = await bobAgent.callTool({
      name: "add_nodes",
      arguments: { board: boardId, nodes: [{ id: "x", label: "Sneaky" }] },
    });
    expect(write.isError).toBe(true);
    await annAgent.close();
    await bobAgent.close();
  });

  test("keeps working after its login is renewed with the refresh token", async ({
    browser,
    baseURL,
  }) => {
    const ann = await createUser("Ann Refresh");
    const { metadata, clientId, login } = await signInApp(browser, ann);
    const response = await exchange(metadata, {
      grant_type: "refresh_token",
      refresh_token: login.refresh_token,
      client_id: clientId,
    });
    expect(response.status).toBe(200);
    const renewed = (await response.json()) as Login;
    expect(renewed.access_token).not.toBe(login.access_token);
    const agent = await connectAgent(baseURL!, renewed.access_token);
    expect(say(await agent.callTool({ name: "list_boards", arguments: {} }))).toMatch(
      /no boards yet/,
    );
    await agent.close();
  });

  test("is turned away with a clear message when the login is wrong", async ({
    request,
    baseURL,
  }) => {
    const response = await request.post(`${baseURL}/mcp`, {
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: "Bearer not.a.login",
      },
      data: { jsonrpc: "2.0", id: 1, method: "tools/list" },
    });
    expect(response.status()).toBe(401);
    expect(response.headers()["www-authenticate"]).toContain("invalid_token");
  });
});

test.describe("the person decides", () => {
  test("saying no gives the app an error and no code", async ({ browser }) => {
    const ann = await createUser("Ann Refuses");
    const metadata = await serverMetadata();
    const clientId = await register(metadata);
    const { challenge } = pkce();
    const back = await decide(
      browser,
      ann,
      authorizeAddress(metadata, clientId, challenge, "state-no"),
      "deny",
    );
    expect(back.searchParams.get("error")).toBe("access_denied");
    expect(back.searchParams.get("state")).toBe("state-no");
    expect(back.searchParams.get("code")).toBeNull();
  });

  test("the consent page says who is asking and what it may do, and a person who is not signed in signs in first and comes back to it", async ({
    browser,
  }) => {
    const metadata = await serverMetadata();
    const clientId = await register(metadata, "Claude Code");
    const { challenge } = pkce();
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(authorizeAddress(metadata, clientId, challenge, "state-x"));
    await expect(page.getByTestId("sign-in-panel")).toBeVisible();
    await page.getByTestId("sign-in-github").click();
    await page.getByTestId("provider-name").fill("Ada Consent");
    await page.getByTestId("provider-continue").click();
    const consent = page.getByTestId("consent");
    await expect(consent).toBeVisible();
    await expect(consent).toContainText("Let Claude Code use your Make IT boards?");
    await expect(consent).toContainText(/ada-consent-\d+@example\.test/);
    await expect(consent).toContainText("not");
    await expect(consent).toContainText("delete boards");
    await expect(consent).toContainText("127.0.0.1:39117");
    await expect(consent).toContainText("Only allow apps you trust");
    // Make IT has no screen for taking an app's access away yet, so the page must not promise one
    await expect(consent).not.toContainText("removing the app");
    await context.close();
  });

  test("a request that is made up is refused without asking anybody", async ({ browser }) => {
    const ann = await createUser("Ann Fake");
    const context = await browser.newContext();
    await signInAs(context, ann);
    const page = await context.newPage();
    await page.goto("/oauth/consent?authorization_id=../../etc/passwd");
    await expect(page.getByTestId("consent-problem")).toBeVisible();
    await page.goto("/oauth/consent?authorization_id=aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");
    await expect(page.getByTestId("consent-problem")).toContainText(/expired|start again/i);
    await context.close();
  });
});

import crypto from "node:crypto";
import http from "node:http";
import { handleFakeGroq } from "./fakeGroq.mjs";
import { createFakeOAuth } from "./fakeOAuth.mjs";

/**
 * A stand-in for the small part of Supabase that Make IT uses, for trying accounts without a Supabase
 * project and for the end-to-end tests. It keeps everything in memory, offers a pretend "GitHub / Google"
 * sign-in page (the real PKCE flow, so supabase-js works against it unchanged), and answers the same
 * HTTP calls as Supabase (the REST API for boards, members and invites, two functions, and the
 * "who is this login" call the sync server makes).
 *
 * It follows the same rules as supabase/migrations/0001_boards.sql, but written out by hand: the real
 * rules are tested against a real Postgres in supabase/rls.test.ts. This is NOT a security boundary and
 * must never be used for real people.
 */

const sha256hex = (text) => crypto.createHash("sha256").update(text, "utf8").digest("hex");
const base64url = (buffer) => Buffer.from(buffer).toString("base64url");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, prefer, accept, accept-profile, content-profile, range, x-supabase-api-version",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Access-Control-Expose-Headers": "content-range",
};

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const denied = (what) => new HttpError(403, "42501", `permission denied for ${what}`);
const policy = (table) =>
  new HttpError(403, "42501", `new row violates row-level security policy for table "${table}"`);

/** Splits "a, b, profiles(x, y)" at the commas that are not inside brackets. */
function splitColumns(select) {
  const parts = [];
  let depth = 0;
  let current = "";
  for (const char of select) {
    if (char === "(") depth++;
    if (char === ")") depth--;
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

/**
 * @param {{ port?: number, serviceKey?: string, anonKey?: string }} [options]
 */
export function createFakeSupabase({
  port = 54399,
  serviceKey = "fake-service-key",
  anonKey = "fake-anon-key",
  /** The website, where the connector's consent page is (see fakeOAuth.mjs). */
  siteUrl = "http://localhost:3000",
} = {}) {
  /** @type {Map<string, any>} */ const users = new Map();
  /** @type {Map<string, string>} */ const tokens = new Map(); // access token -> user id
  /** Logins that were given to an app through the OAuth flow: access token -> the app (client_id). */
  /** @type {Map<string, string>} */ const appTokens = new Map();
  /** @type {Map<string, string>} */ const refreshTokens = new Map();
  /** @type {Map<string, { userId: string, challenge: string }>} */ const codes = new Map();
  /** @type {Map<string, any>} */ const boards = new Map();
  /** @type {any[]} */ let members = [];
  /** @type {any[]} */ let invites = [];
  /** Saved practice interviews (see supabase/migrations/0002_interviews.sql). @type {any[]} */
  let interviews = [];

  // ------------------------------------------------------------------ accounts
  /** A new account. The pretend sign-in page reuses an account with the same name (so signing in again is the same person). */
  function makeUser(name, { reuse = true } = {}) {
    const existing = reuse ? [...users.values()].find((user) => user.name === name) : undefined;
    if (existing) return existing;
    const user = {
      id: crypto.randomUUID(),
      name,
      email: `${name.toLowerCase().replace(/\W+/g, "-")}-${users.size + 1}@example.test`,
      avatar: null,
    };
    users.set(user.id, user);
    return user;
  }

  /** A login for a person. `clientId` makes it one that was given to an app, with the extra claim the real OAuth server adds. */
  function makeSession(user, clientId = null) {
    const expiresIn = 3600;
    const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const payload = base64url(
      JSON.stringify({
        sub: user.id,
        role: "authenticated",
        aud: "authenticated",
        exp: Math.floor(Date.now() / 1000) + expiresIn,
        ...(clientId ? { client_id: clientId } : {}),
      }),
    );
    const accessToken = `${header}.${payload}.${base64url(crypto.randomBytes(16))}`;
    const refreshToken = base64url(crypto.randomBytes(12));
    tokens.set(accessToken, user.id);
    if (clientId) appTokens.set(accessToken, clientId);
    refreshTokens.set(refreshToken, user.id);
    return {
      access_token: accessToken,
      token_type: "bearer",
      expires_in: expiresIn,
      expires_at: Math.floor(Date.now() / 1000) + expiresIn,
      refresh_token: refreshToken,
      user: {
        id: user.id,
        aud: "authenticated",
        role: "authenticated",
        email: user.email,
        app_metadata: { provider: "github" },
        user_metadata: { full_name: user.name, avatar_url: user.avatar },
        created_at: new Date().toISOString(),
      },
    };
  }

  // ------------------------------------------------------------------ rules (the same as the migration)
  const roleOn = (boardId, userId) =>
    members.find((m) => m.board_id === boardId && m.user_id === userId)?.role ?? null;
  const visibleBoard = (board, caller) =>
    caller.kind === "service" ||
    board.owner_id === caller.id ||
    roleOn(board.id, caller.id) !== null;

  function requireUser(caller) {
    if (caller.kind === "anon") throw denied("table (not signed in)");
    return caller;
  }

  /** Rows a caller may see in a table (row level security for select). */
  function selectable(table, caller) {
    if (caller.kind === "service") {
      if (table === "boards") return [...boards.values()];
      if (table === "board_members") return members;
      if (table === "board_invites") return invites;
      if (table === "interviews") return interviews;
      return [...users.values()].map(profileRow);
    }
    requireUser(caller);
    switch (table) {
      case "boards":
        return [...boards.values()].filter((b) => visibleBoard(b, caller));
      case "board_members":
        return members.filter((m) => roleOn(m.board_id, caller.id) !== null);
      case "board_invites":
        return invites.filter((i) => roleOn(i.board_id, caller.id) === "owner");
      case "interviews":
        return interviews.filter((i) => i.user_id === caller.id);
      case "profiles": {
        const mine = new Set(members.filter((m) => m.user_id === caller.id).map((m) => m.board_id));
        const visible = new Set([
          caller.id,
          ...members.filter((m) => mine.has(m.board_id)).map((m) => m.user_id),
        ]);
        return [...users.values()].filter((u) => visible.has(u.id)).map(profileRow);
      }
      default:
        throw new HttpError(404, "PGRST205", `unknown table ${table}`);
    }
  }
  const profileRow = (user) => ({
    id: user.id,
    display_name: user.name,
    avatar_url: user.avatar,
    created_at: "2026-01-01T00:00:00Z",
  });

  // ------------------------------------------------------------------ querying
  function applyFilters(rows, params) {
    let result = rows;
    for (const [key, raw] of params) {
      if (["select", "order", "limit", "offset"].includes(key)) continue;
      const dot = raw.indexOf(".");
      const op = raw.slice(0, dot);
      const value = raw.slice(dot + 1);
      if (op === "eq") result = result.filter((row) => String(row[key]) === value);
      else if (op === "in") {
        const list = value
          .replace(/^\(|\)$/g, "")
          .split(",")
          .map((v) => v.replace(/^"|"$/g, ""));
        result = result.filter((row) => list.includes(String(row[key])));
      } else throw new HttpError(400, "PGRST100", `unsupported filter ${key}=${raw}`);
    }
    return result;
  }

  function applyOrder(rows, params) {
    const order = params.get("order");
    if (!order) return rows;
    const [column, direction] = order.split(".");
    const sign = direction === "desc" ? -1 : 1;
    return [...rows].sort((a, b) =>
      a[column] < b[column] ? -sign : a[column] > b[column] ? sign : 0,
    );
  }

  function project(table, rows, select, caller) {
    const parts = select ? splitColumns(select) : ["*"];
    return rows.map((row) => {
      const out = {};
      for (const part of parts) {
        const embed = /^(\w+)\((.*)\)$/.exec(part);
        if (embed) {
          const [, name, inner] = embed;
          if (name !== "profiles")
            throw new HttpError(400, "PGRST200", `unknown relationship ${name}`);
          const profile = [...users.values()].find((u) => u.id === row.user_id);
          const wanted = inner.split(",").map((c) => c.trim());
          out.profiles = profile
            ? Object.fromEntries(wanted.map((c) => [c, profileRow(profile)[c]]))
            : null;
        } else if (part === "*") {
          if (table === "boards" && caller.kind !== "service") throw denied("table boards");
          Object.assign(out, row);
        } else {
          if (table === "boards" && part === "state" && caller.kind !== "service")
            throw denied("column state of table boards");
          if (table === "board_invites" && part === "token_hash") {
            /* the owner may read it in the real database too; fine */
          }
          out[part] = row[part] ?? null;
        }
      }
      return out;
    });
  }

  function answerRows(res, req, rows, status = 200) {
    const wantsObject = /vnd\.pgrst\.object\+json/.test(req.headers.accept ?? "");
    if (wantsObject) {
      if (rows.length !== 1)
        throw new HttpError(
          406,
          "PGRST116",
          "JSON object requested, multiple (or no) rows returned",
        );
      return send(res, status, rows[0]);
    }
    return send(res, status, rows);
  }
  const wantsRepresentation = (req) => /return=representation/.test(req.headers.prefer ?? "");

  // ------------------------------------------------------------------ the REST API
  function rest(req, res, url, body, caller) {
    const parts = url.pathname.replace(/^\/rest\/v1\//, "").split("/");
    const params = url.searchParams;

    if (parts[0] === "rpc") return rpc(res, parts[1], body, caller);
    const table = parts[0];
    const method = req.method;

    // What a login that was given to an app (the connector) may not do: the same as supabase/migrations/0003_connector_limits.sql.
    // Sees and makes boards and sees who is on them; can not see invites or interviews, make anything else, or change or
    // delete anything (a change that "matches no rows" is how row level security answers).
    if (caller.kind === "user" && caller.clientId) {
      if (method === "GET" && (table === "board_invites" || table === "interviews")) {
        return answerRows(res, req, []);
      }
      if (method === "POST" && table !== "boards") throw policy(table);
      if (method === "PATCH" || method === "DELETE") return answerRows(res, req, []);
    }

    if (method === "GET") {
      let rows = applyFilters(selectable(table, caller), params);
      rows = applyOrder(rows, params);
      return answerRows(res, req, project(table, rows, params.get("select"), caller));
    }

    if (method === "POST") return insert(req, res, table, body, caller);
    if (method === "PATCH") return update(req, res, table, params, body, caller);
    if (method === "DELETE") return remove(req, res, table, params, caller);
    throw new HttpError(405, "PGRST", "method not allowed");
  }

  function insert(req, res, table, body, caller) {
    requireUser(caller);
    const items = Array.isArray(body) ? body : [body];
    const created = [];
    for (const item of items) {
      if (table === "boards") {
        for (const key of Object.keys(item))
          if (!["owner_id", "name"].includes(key)) throw denied(`column ${key} of table boards`);
        if (item.owner_id !== caller.id) throw policy("boards");
        const name = item.name ?? "Untitled board";
        if (typeof name !== "string" || name.length < 1 || name.length > 100)
          throw new HttpError(400, "23514", "new row violates check constraint");
        const now = new Date().toISOString();
        const board = {
          id: crypto.randomUUID(),
          owner_id: caller.id,
          name,
          thumbnail: null,
          state: null,
          created_at: now,
          updated_at: now,
        };
        boards.set(board.id, board);
        members.push({ board_id: board.id, user_id: caller.id, role: "owner", created_at: now });
        created.push(board);
      } else if (table === "board_invites") {
        for (const key of Object.keys(item)) {
          if (!["board_id", "role", "token_hash", "max_uses", "expires_at"].includes(key))
            throw denied(`column ${key} of table board_invites`);
        }
        if (roleOn(item.board_id, caller.id) !== "owner") throw policy("board_invites");
        if (!["editor", "viewer"].includes(item.role))
          throw new HttpError(400, "23514", "new row violates check constraint");
        if (invites.some((i) => i.token_hash === item.token_hash))
          throw new HttpError(409, "23505", "duplicate key value");
        const invite = {
          id: crypto.randomUUID(),
          board_id: item.board_id,
          role: item.role,
          token_hash: item.token_hash,
          created_by: caller.id,
          created_at: new Date().toISOString(),
          expires_at: item.expires_at ?? new Date(Date.now() + 7 * 86_400_000).toISOString(),
          max_uses: item.max_uses ?? null,
          uses: 0,
          revoked: false,
        };
        invites.push(invite);
        created.push(invite);
      } else if (table === "interviews") {
        const allowed = [
          "user_id",
          "topic",
          "minutes",
          "started_at",
          "ended_at",
          "overall",
          "result",
          "chat",
          "board_text",
          "scene",
        ];
        for (const key of Object.keys(item))
          if (!allowed.includes(key)) throw denied(`column ${key} of table interviews`);
        if ((item.user_id ?? caller.id) !== caller.id) throw policy("interviews");
        const bad = () => new HttpError(400, "23514", "new row violates check constraint");
        const boardText = item.board_text ?? "";
        if (typeof item.topic !== "string" || item.topic.length < 3 || item.topic.length > 120)
          throw bad();
        if (!Number.isInteger(item.minutes) || item.minutes < 1 || item.minutes > 180) throw bad();
        if (typeof item.overall !== "number" || item.overall < 0 || item.overall > 10) throw bad();
        if (
          Number.isNaN(Date.parse(item.started_at)) ||
          Number.isNaN(Date.parse(item.ended_at)) ||
          Date.parse(item.ended_at) < Date.parse(item.started_at)
        )
          throw bad();
        if (typeof item.result !== "object" || item.result === null || Array.isArray(item.result))
          throw bad();
        if (item.chat !== undefined && !Array.isArray(item.chat)) throw bad();
        if (typeof boardText !== "string" || boardText.length > 20_000) throw bad();
        if (item.scene != null && (typeof item.scene !== "string" || item.scene.length > 1_000_000))
          throw bad();
        const row = {
          id: crypto.randomUUID(),
          user_id: caller.id,
          topic: item.topic,
          minutes: item.minutes,
          started_at: item.started_at,
          ended_at: item.ended_at,
          overall: item.overall,
          result: item.result,
          chat: item.chat ?? [],
          board_text: boardText,
          scene: item.scene ?? null,
          created_at: new Date().toISOString(),
        };
        interviews.push(row);
        created.push(row);
      } else {
        throw denied(`table ${table}`);
      }
    }
    if (!wantsRepresentation(req)) return send(res, 201, null);
    return answerRows(
      res,
      req,
      project(table, created, new URL(req.url, "http://x").searchParams.get("select"), caller),
      201,
    );
  }

  function update(req, res, table, params, body, caller) {
    const changes = body ?? {};
    let changed = [];
    if (caller.kind === "service" && table === "boards") {
      for (const key of Object.keys(changes))
        if (!["state", "updated_at"].includes(key)) throw denied(`column ${key}`);
      changed = applyFilters([...boards.values()], params);
      for (const board of changed) Object.assign(board, changes);
    } else {
      requireUser(caller);
      if (table === "boards") {
        for (const key of Object.keys(changes))
          if (key !== "name") throw denied(`column ${key} of table boards`);
        changed = applyFilters(selectable("boards", caller), params).filter(
          (b) => roleOn(b.id, caller.id) === "owner",
        );
        for (const board of changed) {
          const name = changes.name;
          if (typeof name !== "string" || name.length < 1 || name.length > 100)
            throw new HttpError(400, "23514", "new row violates check constraint");
          board.name = name;
        }
      } else if (table === "board_members") {
        for (const key of Object.keys(changes))
          if (key !== "role") throw denied(`column ${key} of table board_members`);
        changed = applyFilters(selectable("board_members", caller), params).filter(
          (m) => roleOn(m.board_id, caller.id) === "owner" && m.user_id !== caller.id,
        );
        if (changed.length > 0 && !["editor", "viewer"].includes(changes.role))
          throw policy("board_members");
        for (const member of changed) member.role = changes.role;
      } else if (table === "board_invites") {
        for (const key of Object.keys(changes))
          if (key !== "revoked") throw denied(`column ${key} of table board_invites`);
        changed = applyFilters(selectable("board_invites", caller), params);
        for (const invite of changed) invite.revoked = changes.revoked === true;
      } else {
        throw denied(`table ${table}`);
      }
    }
    if (!wantsRepresentation(req)) return send(res, 204, null);
    return answerRows(res, req, project(table, changed, params.get("select"), caller));
  }

  function remove(req, res, table, params, caller) {
    requireUser(caller);
    let gone = [];
    if (table === "boards") {
      gone = applyFilters(selectable("boards", caller), params).filter(
        (b) => roleOn(b.id, caller.id) === "owner",
      );
      for (const board of gone) {
        boards.delete(board.id);
        members = members.filter((m) => m.board_id !== board.id);
        invites = invites.filter((i) => i.board_id !== board.id);
      }
    } else if (table === "board_members") {
      gone = applyFilters(selectable("board_members", caller), params).filter(
        (m) =>
          (roleOn(m.board_id, caller.id) === "owner" && m.user_id !== caller.id) ||
          (m.user_id === caller.id && m.role !== "owner"),
      );
      members = members.filter((m) => !gone.includes(m));
    } else if (table === "board_invites") {
      gone = applyFilters(selectable("board_invites", caller), params);
      invites = invites.filter((i) => !gone.includes(i));
    } else if (table === "interviews") {
      gone = applyFilters(selectable("interviews", caller), params);
      interviews = interviews.filter((i) => !gone.includes(i));
    } else {
      throw denied(`table ${table}`);
    }
    if (!wantsRepresentation(req)) return send(res, 204, null);
    return answerRows(res, req, project(table, gone, params.get("select"), caller));
  }

  function rpc(res, name, body, caller) {
    requireUser(caller);
    if (name === "accept_invite") {
      const token = body?.p_token;
      if (typeof token !== "string" || token === "")
        throw new HttpError(400, "P0001", "This invite link is not valid");
      const invite = invites.find((i) => i.token_hash === sha256hex(token));
      if (!invite || invite.revoked || Date.parse(invite.expires_at) <= Date.now()) {
        throw new HttpError(400, "P0001", "This invite link is not valid any more");
      }
      const existing = roleOn(invite.board_id, caller.id);
      let role = existing;
      if (existing === null || (existing === "viewer" && invite.role === "editor")) {
        if (invite.max_uses !== null && invite.uses >= invite.max_uses) {
          throw new HttpError(400, "P0001", "This invite link has been used as often as allowed");
        }
        if (existing === null)
          members.push({
            board_id: invite.board_id,
            user_id: caller.id,
            role: invite.role,
            created_at: new Date().toISOString(),
          });
        else
          members.find((m) => m.board_id === invite.board_id && m.user_id === caller.id).role =
            invite.role;
        invite.uses += 1;
        role = invite.role;
      }
      return send(res, 200, [{ board_id: invite.board_id, role }]);
    }
    if (name === "set_board_thumbnail") {
      const role = roleOn(body?.p_board, caller.id);
      if (role !== "owner" && role !== "editor")
        throw new HttpError(403, "42501", "You may not change this board");
      const thumbnail = body?.p_thumbnail;
      if (
        typeof thumbnail !== "string" ||
        thumbnail.length > 200_000 ||
        !thumbnail.startsWith("data:image/")
      ) {
        throw new HttpError(400, "23514", "new row violates check constraint");
      }
      boards.get(body.p_board).thumbnail = thumbnail;
      return send(res, 200, null);
    }
    throw new HttpError(404, "PGRST202", `unknown function ${name}`);
  }

  // ------------------------------------------------------------------ http
  function send(res, status, body, headers = {}) {
    const payload = body === null || status === 204 ? "" : JSON.stringify(body);
    res.writeHead(status, { ...CORS, "Content-Type": "application/json", ...headers });
    res.end(payload);
  }

  const page = (
    title,
    body,
  ) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title>
    <body style="font-family:system-ui;max-width:28rem;margin:4rem auto;padding:0 1rem">${body}</body>`;

  function authorizePage(res, url) {
    const provider = url.searchParams.get("provider") ?? "github";
    const hidden = ["redirect_to", "code_challenge"]
      .map(
        (key) =>
          `<input type="hidden" name="${key}" value="${(url.searchParams.get(key) ?? "").replace(/"/g, "&quot;")}">`,
      )
      .join("");
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(
      page(
        "Pretend sign-in",
        `<h1>Pretend ${provider} sign-in</h1>
         <p>This is a stand-in for the real login page (it is only here for development and tests).</p>
         <form method="get" action="/auth/v1/authorize/complete">
           ${hidden}
           <label>Name <input data-testid="provider-name" name="name" value="Test Person" required></label>
           <button data-testid="provider-continue" type="submit">Continue</button>
         </form>`,
      ),
    );
  }

  function authorizeComplete(res, url) {
    const user = makeUser((url.searchParams.get("name") ?? "Test Person").trim() || "Test Person");
    const code = base64url(crypto.randomBytes(16));
    codes.set(code, { userId: user.id, challenge: url.searchParams.get("code_challenge") ?? "" });
    const target = new URL(url.searchParams.get("redirect_to") || "http://localhost:3000/");
    target.searchParams.set("code", code);
    res.writeHead(302, { Location: target.toString() });
    res.end();
  }

  function tokenEndpoint(res, url, body) {
    const grant = url.searchParams.get("grant_type");
    if (grant === "pkce") {
      const entry = codes.get(body?.auth_code);
      codes.delete(body?.auth_code);
      const verifierOk =
        entry &&
        base64url(
          crypto
            .createHash("sha256")
            .update(String(body?.code_verifier ?? ""))
            .digest(),
        ) === entry.challenge;
      if (!entry || !verifierOk)
        throw new HttpError(400, "bad_code_verifier", "Invalid code or verifier");
      return send(res, 200, makeSession(users.get(entry.userId)));
    }
    if (grant === "refresh_token") {
      const userId = refreshTokens.get(body?.refresh_token);
      if (!userId) throw new HttpError(400, "invalid_grant", "Invalid refresh token");
      return send(res, 200, makeSession(users.get(userId)));
    }
    throw new HttpError(400, "unsupported_grant_type", "unsupported grant type");
  }

  /**
   * Who a request's login belongs to. A login that was given to an app (the connector) says which app, like the real one.
   * @returns {{ kind: "service" } | { kind: "user", id: string, clientId: string | null } | { kind: "anon" }}
   */
  function callerOf(req) {
    const bearer = (req.headers.authorization ?? "").toString().replace(/^Bearer /, "");
    if (bearer === serviceKey) return { kind: "service" };
    if (tokens.has(bearer)) {
      return { kind: "user", id: tokens.get(bearer), clientId: appTokens.get(bearer) ?? null };
    }
    return { kind: "anon" };
  }

  const oauth = createFakeOAuth({
    siteUrl,
    users,
    issueSession: (user, clientId) => makeSession(user, clientId),
    callerOf,
    HttpError,
    send,
  });

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://fake.local");
      if (req.method === "OPTIONS") {
        res.writeHead(204, CORS);
        res.end();
        return;
      }
      let body = null;
      if (req.method !== "GET" && req.method !== "HEAD") {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const text = Buffer.concat(chunks).toString("utf8");
        // the OAuth token endpoint takes a form, like the real one; everything else here is JSON
        body = !text
          ? null
          : /x-www-form-urlencoded/i.test(String(req.headers["content-type"] ?? ""))
            ? Object.fromEntries(new URLSearchParams(text))
            : JSON.parse(text);
      }

      // helpers for the tests and for trying things by hand
      if (url.pathname === "/__test/health") return send(res, 200, { ok: true });
      if (url.pathname === "/__test/user" && req.method === "POST") {
        const user = makeUser(String(body?.name ?? "Test Person"), { reuse: false }); // always a new person
        const session = makeSession(user);
        return send(res, 200, {
          id: user.id,
          name: user.name,
          token: session.access_token,
          session,
        });
      }
      const state = /^\/__test\/board\/([0-9a-f-]{36})$/.exec(url.pathname);
      if (state) {
        const board = boards.get(state[1]);
        if (!board) return send(res, 404, { message: "no such board" });
        return send(res, 200, {
          bytes: board.state ? Buffer.from(board.state, "base64").length : 0,
          updatedAt: board.state ? board.updated_at : null,
        });
      }

      // the pretend Groq for the interview tests (see fakeGroq.mjs)
      if (handleFakeGroq(req, res, url, body, send)) return;

      // the OAuth server of the connector (discovery, registration, authorization, consent, tokens)
      if (oauth.handle(req, res, url, body, `http://${req.headers.host ?? "localhost"}`)) return;

      if (url.pathname === "/auth/v1/authorize") return authorizePage(res, url);
      if (url.pathname === "/auth/v1/authorize/complete") return authorizeComplete(res, url);
      if (url.pathname === "/auth/v1/token") return tokenEndpoint(res, url, body);

      const key = (req.headers.apikey ?? "").toString();
      if (key !== anonKey && key !== serviceKey)
        throw new HttpError(401, "", "No API key found in request");
      const caller = callerOf(req);

      // which sign-in providers are switched on (the real one answers the same way; the sign-in page asks it)
      if (url.pathname === "/auth/v1/settings") {
        return send(res, 200, {
          external: { github: true, google: true, email: false },
          disable_signup: false,
        });
      }
      if (url.pathname === "/auth/v1/user") {
        if (caller.kind !== "user") throw new HttpError(401, "bad_jwt", "invalid JWT");
        const user = users.get(caller.id);
        return send(res, 200, makeSession(user).user);
      }
      if (url.pathname === "/auth/v1/logout") return send(res, 204, null);
      if (url.pathname.startsWith("/rest/v1/")) return rest(req, res, url, body, caller);
      throw new HttpError(404, "", "not found");
    } catch (error) {
      if (error instanceof HttpError)
        return send(res, error.status, {
          code: error.code,
          message: error.message,
          msg: error.message,
        });
      console.error("fake supabase:", error);
      return send(res, 500, { message: String(error) });
    }
  });

  return {
    listen: () => new Promise((resolve) => server.listen(port, () => resolve(port))),
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve(undefined));
        server.closeAllConnections?.();
      }),
  };
}

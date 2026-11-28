const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ROLES = new Set(["owner", "editor", "viewer"]);

/** An id from outside goes into an address, so it must be exactly an id and nothing else. */
function checkId(value, what) {
  if (typeof value !== "string" || !UUID.test(value)) throw new Error(`${what} is not a valid id`);
  return value;
}

/**
 * The board service of the sync server, on top of a Supabase project. It uses the **service role
 * key**, which can do anything in the database, so it lives only in the server's environment (never in
 * the browser). What it does with it is narrow: ask who a login belongs to, read a person's role on a
 * board, read and write the saved drawing of a board.
 *
 * @param {{ url: string, serviceKey: string, fetch?: typeof fetch, timeoutMs?: number }} options
 * @returns {import("./createServer.js").BoardService}
 */
export function createSupabaseBoards({
  url,
  serviceKey,
  fetch: fetchImpl = globalThis.fetch,
  timeoutMs = 10_000,
}) {
  if (!url) throw new Error("the Supabase address is missing (SUPABASE_URL)");
  if (!serviceKey)
    throw new Error("the Supabase service role key is missing (SUPABASE_SERVICE_ROLE_KEY)");
  const base = url.replace(/\/+$/, "");

  /** Asks Supabase something, with a time limit. */
  const ask = (path, { method = "GET", token = serviceKey, body } = {}) =>
    fetchImpl(`${base}${path}`, {
      method,
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${token}`,
        ...(body === undefined
          ? {}
          : { "Content-Type": "application/json", Prefer: "return=minimal" }),
      },
      body,
      signal: AbortSignal.timeout(timeoutMs),
    });

  async function roleOf(boardId, userId) {
    const board = checkId(boardId, "the board");
    const user = checkId(userId, "the person");
    const response = await ask(
      `/rest/v1/board_members?board_id=eq.${board}&user_id=eq.${user}&select=role`,
    );
    if (!response.ok) throw new Error(`could not read the members (${response.status})`);
    const rows = await response.json();
    const role = Array.isArray(rows) ? rows[0]?.role : undefined;
    return ROLES.has(role) ? role : null;
  }

  return {
    roleOf,

    async authorize(boardId, token) {
      checkId(boardId, "the board");
      // Supabase checks the login itself (signature, expiry) and tells us who it is
      const response = await ask("/auth/v1/user", { token });
      if (response.status === 401 || response.status === 403) return null;
      if (!response.ok) throw new Error(`could not check the login (${response.status})`);
      const user = await response.json();
      const userId = checkId(user?.id, "the person");
      return { userId, role: await roleOf(boardId, userId) };
    },

    async load(boardId) {
      const board = checkId(boardId, "the board");
      const response = await ask(`/rest/v1/boards?id=eq.${board}&select=state`);
      if (!response.ok) throw new Error(`could not read the board (${response.status})`);
      const rows = await response.json();
      const state = Array.isArray(rows) ? rows[0]?.state : null;
      return typeof state === "string" && state !== ""
        ? new Uint8Array(Buffer.from(state, "base64"))
        : null;
    },

    async save(boardId, update) {
      const board = checkId(boardId, "the board");
      const response = await ask(`/rest/v1/boards?id=eq.${board}`, {
        method: "PATCH",
        body: JSON.stringify({
          state: Buffer.from(update).toString("base64"),
          updated_at: new Date().toISOString(),
        }),
      });
      if (!response.ok) throw new Error(`could not save the board (${response.status})`);
    },
  };
}

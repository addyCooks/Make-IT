import crypto from "node:crypto";

const base64url = (buffer) => Buffer.from(buffer).toString("base64url");

/** The addresses an app may be sent back to: the web, and a loopback address (a coding agent on the same computer). */
function isSafeRedirect(uri) {
  try {
    const address = new URL(uri);
    if (address.protocol === "https:") return true;
    return (
      address.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(address.hostname)
    );
  } catch {
    return false;
  }
}

/** An OAuth error, in the shape OAuth uses (not Supabase's own). */
const oauthError = (HttpError, status, error, description) =>
  Object.assign(new HttpError(status, error, description), { oauth: true });

/**
 * A stand-in for Supabase's OAuth 2.1 server (the part the Make IT connector uses), for the end-to-end tests and for trying
 * the connector without a Supabase project: discovery, dynamic client registration, the authorization request that sends
 * the person to the website's consent page, the consent decision, and the token endpoint with PKCE and refresh tokens.
 * It follows the same flow as the real one (see docs/mcp.md), but it is NOT a security boundary.
 *
 * @param {object} options
 * @param {string} options.siteUrl  The website, where the consent page is.
 * @param {Map<string, any>} options.users
 * @param {(user: any, clientId: string) => any} options.issueSession  Makes a login for a person, given to an app.
 * @param {(request: any) => any} options.callerOf  Who a request's login belongs to.
 * @param {typeof Error} options.HttpError
 * @param {(res: any, status: number, body: any, headers?: object) => void} options.send
 */
export function createFakeOAuth({ siteUrl, users, issueSession, callerOf, HttpError, send }) {
  /** @type {Map<string, { client_id: string, client_name: string, redirect_uris: string[] }>} */
  const clients = new Map();
  /** @type {Map<string, any>} */ const authorizations = new Map();
  /** @type {Map<string, any>} */ const codes = new Map();
  /** @type {Map<string, { userId: string, clientId: string }>} */ const refreshes = new Map();
  const fail = (status, error, description) => oauthError(HttpError, status, error, description);

  function metadata(base) {
    return {
      issuer: `${base}/auth/v1`,
      authorization_endpoint: `${base}/auth/v1/oauth/authorize`,
      token_endpoint: `${base}/auth/v1/oauth/token`,
      registration_endpoint: `${base}/auth/v1/oauth/clients/register`,
      jwks_uri: `${base}/auth/v1/.well-known/jwks.json`,
      scopes_supported: ["openid", "email", "profile", "phone"],
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
    };
  }

  function register(res, body) {
    const name = typeof body?.client_name === "string" ? body.client_name.trim() : "";
    const uris = Array.isArray(body?.redirect_uris) ? body.redirect_uris : [];
    if (
      name === "" ||
      uris.length === 0 ||
      !uris.every((uri) => typeof uri === "string" && isSafeRedirect(uri))
    ) {
      throw fail(400, "invalid_client_metadata", "a name and safe redirect_uris are needed");
    }
    const client = { client_id: crypto.randomUUID(), client_name: name, redirect_uris: uris };
    clients.set(client.client_id, client);
    return send(res, 201, {
      ...client,
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    });
  }

  function authorize(res, url) {
    const query = url.searchParams;
    const client = clients.get(query.get("client_id") ?? "");
    if (!client) throw fail(400, "invalid_client", "unknown client");
    const redirectUri = query.get("redirect_uri") ?? "";
    if (!client.redirect_uris.includes(redirectUri)) {
      throw fail(400, "invalid_request", "redirect_uri is not one the client registered");
    }
    if (query.get("response_type") !== "code")
      throw fail(400, "unsupported_response_type", "use code");
    if (!query.get("code_challenge") || query.get("code_challenge_method") !== "S256") {
      throw fail(400, "invalid_request", "PKCE with S256 is required");
    }
    const id = crypto.randomUUID();
    authorizations.set(id, {
      id,
      client,
      redirectUri,
      state: query.get("state"),
      challenge: query.get("code_challenge"),
      scope: query.get("scope") ?? "email",
      userId: null,
    });
    res.writeHead(302, { Location: `${siteUrl}/oauth/consent?authorization_id=${id}` });
    res.end();
  }

  /** The request of this person's own browser session (not the app's login). */
  function authorizationOf(req, id) {
    const caller = callerOf(req);
    if (caller.kind !== "user") throw fail(401, "unauthorized", "sign in first");
    const authorization = authorizations.get(id);
    if (!authorization) throw fail(404, "not_found", "authorization not found");
    if (authorization.userId !== null && authorization.userId !== caller.id) {
      throw fail(403, "access_denied", "this request belongs to somebody else");
    }
    authorization.userId = caller.id;
    return { authorization, caller };
  }

  function details(req, res, id) {
    const { authorization, caller } = authorizationOf(req, id);
    const user = users.get(caller.id);
    return send(res, 200, {
      authorization_id: authorization.id,
      redirect_uri: authorization.redirectUri,
      client: {
        id: authorization.client.client_id,
        name: authorization.client.client_name,
        uri: "",
        logo_uri: "",
      },
      user: { id: user.id, email: user.email },
      scope: authorization.scope,
    });
  }

  function consent(req, res, id, body) {
    const { authorization, caller } = authorizationOf(req, id);
    const back = new URL(authorization.redirectUri);
    if (body?.action === "approve") {
      const code = base64url(crypto.randomBytes(24));
      codes.set(code, { ...authorization, userId: caller.id });
      back.searchParams.set("code", code);
    } else if (body?.action === "deny") {
      back.searchParams.set("error", "access_denied");
    } else {
      throw fail(400, "invalid_request", "action must be approve or deny");
    }
    if (authorization.state) back.searchParams.set("state", authorization.state);
    authorizations.delete(id); // one decision per request
    return send(res, 200, { redirect_url: back.toString() });
  }

  function token(res, body) {
    const grant = body?.grant_type;
    if (grant === "authorization_code") {
      const entry = codes.get(body?.code);
      codes.delete(body?.code); // a code works once
      const challenge = base64url(
        crypto
          .createHash("sha256")
          .update(String(body?.code_verifier ?? ""))
          .digest(),
      );
      if (
        !entry ||
        entry.client.client_id !== body?.client_id ||
        entry.redirectUri !== body?.redirect_uri
      ) {
        throw fail(400, "invalid_grant", "the code is not valid");
      }
      if (challenge !== entry.challenge)
        throw fail(400, "invalid_grant", "the code_verifier does not match");
      return issue(res, entry.userId, entry.client.client_id);
    }
    if (grant === "refresh_token") {
      const entry = refreshes.get(body?.refresh_token);
      refreshes.delete(body?.refresh_token); // refresh tokens are used once and replaced
      if (!entry || entry.clientId !== body?.client_id)
        throw fail(400, "invalid_grant", "the refresh token is not valid");
      return issue(res, entry.userId, entry.clientId);
    }
    throw fail(400, "unsupported_grant_type", "use authorization_code or refresh_token");
  }

  function issue(res, userId, clientId) {
    const session = issueSession(users.get(userId), clientId);
    refreshes.set(session.refresh_token, { userId, clientId });
    return send(res, 200, {
      access_token: session.access_token,
      token_type: "bearer",
      expires_in: session.expires_in,
      refresh_token: session.refresh_token,
      scope: "email",
    });
  }

  return {
    /** Answers the OAuth requests. Gives true when the request was one of them. */
    handle(req, res, url, body, base) {
      const { pathname } = url;
      if (
        req.method === "GET" &&
        (pathname === "/.well-known/oauth-authorization-server/auth/v1" ||
          pathname === "/auth/v1/.well-known/oauth-authorization-server")
      ) {
        send(res, 200, metadata(base));
        return true;
      }
      if (req.method === "POST" && pathname === "/auth/v1/oauth/clients/register") {
        register(res, body);
        return true;
      }
      if (req.method === "GET" && pathname === "/auth/v1/oauth/authorize") {
        authorize(res, url);
        return true;
      }
      if (req.method === "POST" && pathname === "/auth/v1/oauth/token") {
        token(res, body);
        return true;
      }
      const request = /^\/auth\/v1\/oauth\/authorizations\/([\w-]+)(\/consent)?$/.exec(pathname);
      if (request) {
        if (request[2] && req.method === "POST") consent(req, res, request[1], body);
        else if (!request[2] && req.method === "GET") details(req, res, request[1]);
        else return false;
        return true;
      }
      return false;
    },
  };
}

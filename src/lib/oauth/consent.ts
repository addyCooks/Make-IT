// The consent step of "Sign in with Make IT": an app (Claude, a coding agent) asks to use a person's boards, Supabase
// sends the person to our consent page with an `authorization_id`, and the page asks them to allow or deny. This file is
// the logic of that page as plain functions; the page itself only shows it.

/** What Supabase tells us about the request that needs a decision. */
export interface AuthorizationDetails {
  authorization_id: string;
  /** Where the app wants the person to be sent back to. */
  redirect_uri: string;
  client: { id: string; name: string; uri: string; logo_uri: string };
  user: { id: string; email: string };
  scope: string;
}

/** An address to send the person to. */
export interface Redirect {
  redirect_url: string;
}

type Answer<T> = { data: T | null; error: { message: string } | null };

/** The three calls of Supabase's OAuth server that the consent page uses (supabase.auth.oauth has them). */
export interface ConsentClient {
  getAuthorizationDetails(id: string): Promise<Answer<AuthorizationDetails | Redirect>>;
  approveAuthorization(id: string): Promise<Answer<Redirect>>;
  denyAuthorization(id: string): Promise<Answer<Redirect>>;
}

export type ConsentState =
  | {
      kind: "ask";
      authorizationId: string;
      clientName: string;
      /** The app's own website, or "" when it did not give one. */
      clientSite: string;
      /** The place the person is sent back to, shown so they can see who really gets the answer. */
      returnsTo: string;
      email: string;
    }
  /** Already decided before: go straight back. */
  | { kind: "go"; url: string }
  | { kind: "problem"; message: string };

const ID = /^[A-Za-z0-9_-]{8,200}$/;
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

const START_AGAIN =
  "This request could not be found, or it has expired. Go back to the app and start again.";
const NOT_SAFE =
  "The app asked to be sent back to an address that is not safe, so nothing was done.";

/** The id Supabase puts in the address of the consent page. Anything else is not one. */
export function isAuthorizationId(value: unknown): value is string {
  return typeof value === "string" && ID.test(value);
}

/** The consent page for a request: where a person who has to sign in first is sent back to. */
export function consentPath(authorizationId: string): string {
  return `/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`;
}

/**
 * May the browser be sent to this address? Only the web (https), and a loopback address over http (a coding agent on the
 * same computer listens there). Nothing that runs code, nothing relative, nothing on another kind of address.
 */
export function isSafeRedirect(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:") return true;
    return parsed.protocol === "http:" && LOOPBACK.has(parsed.hostname);
  } catch {
    return false;
  }
}

const problem = (message: string): ConsentState => ({ kind: "problem", message });

/** Asks Supabase about the request and says what the page should do. */
export async function loadConsent(
  client: ConsentClient,
  authorizationId: string,
): Promise<ConsentState> {
  if (!isAuthorizationId(authorizationId)) {
    return problem("This sign-in link is not valid. Go back to the app and start again.");
  }
  try {
    const { data, error } = await client.getAuthorizationDetails(authorizationId);
    if (error || !data) return problem(START_AGAIN);
    if ("redirect_url" in data) {
      return isSafeRedirect(data.redirect_url)
        ? { kind: "go", url: data.redirect_url }
        : problem(NOT_SAFE);
    }
    if (!isSafeRedirect(data.redirect_uri)) return problem(NOT_SAFE);
    const site = data.client.uri ?? "";
    return {
      kind: "ask",
      authorizationId,
      clientName: data.client.name?.trim() || "An app",
      clientSite: /^https?:\/\//i.test(site) ? site : "",
      returnsTo: new URL(data.redirect_uri).host,
      email: data.user.email,
    };
  } catch {
    return problem("Could not reach the sign-in service. Try again in a moment.");
  }
}

/** Allows or denies. The answer is the address to send the person to (the app is told either way), or a problem. */
export async function decide(
  client: ConsentClient,
  authorizationId: string,
  choice: "approve" | "deny",
): Promise<{ url: string } | { problem: string }> {
  if (!isAuthorizationId(authorizationId)) return { problem: START_AGAIN };
  try {
    const { data, error } =
      choice === "approve"
        ? await client.approveAuthorization(authorizationId)
        : await client.denyAuthorization(authorizationId);
    if (error || !data) return { problem: START_AGAIN };
    return isSafeRedirect(data.redirect_url) ? { url: data.redirect_url } : { problem: NOT_SAFE };
  } catch {
    return { problem: "Could not reach the sign-in service. Try again in a moment." };
  }
}

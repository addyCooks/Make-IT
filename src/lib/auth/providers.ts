/** The sign-in providers the app has a button for, in the order they are shown. */
export const PROVIDERS = ["github", "google"] as const;
export type SignInProvider = (typeof PROVIDERS)[number];

/**
 * Which of the providers a Supabase project has switched on, from its public settings (`/auth/v1/settings`, whose
 * `external` part says `github: true` and so on). null when the settings do not say (nothing readable, or neither provider
 * listed), so the caller can keep both buttons and let Supabase answer.
 */
export function enabledProviders(settings: unknown): SignInProvider[] | null {
  if (typeof settings !== "object" || settings === null) return null;
  const external = (settings as { external?: unknown }).external;
  if (typeof external !== "object" || external === null) return null;
  const flags = external as Record<string, unknown>;
  if (!PROVIDERS.some((name) => typeof flags[name] === "boolean")) return null;
  return PROVIDERS.filter((name) => flags[name] === true);
}

/** The buttons to show: only what is switched on, or both when it could not be found out. */
export function shownProviders(enabled: SignInProvider[] | null): SignInProvider[] {
  return enabled === null ? [...PROVIDERS] : enabled;
}

/** What Supabase said when a sign-in could not start, in words a person can use. */
export function friendlySignInError(message: string): string {
  const text = message.trim();
  if (text === "") return "Sign-in did not work. Please try again.";
  if (/unsupported provider|provider is not enabled/i.test(text)) {
    return "That sign-in is not switched on for this site yet. Please use another one.";
  }
  if (/requested path is invalid|redirect/i.test(text)) {
    return "This website's address is not allowed for sign-in yet. The site's owner has to add it in Supabase.";
  }
  return text;
}

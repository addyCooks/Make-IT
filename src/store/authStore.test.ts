import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialAuthState, useAuthStore, type AuthClient } from "./authStore";

type Listener = (event: string, session: unknown) => void;

function session(id = "user-1", extra: Record<string, unknown> = {}) {
  return {
    access_token: `token-for-${id}`,
    user: {
      id,
      email: `${id}@example.test`,
      user_metadata: { full_name: "Ada Lovelace", avatar_url: "https://img.example/ada.png" },
      ...extra,
    },
  };
}

function fakeClient(initial: ReturnType<typeof session> | null = null) {
  let listener: Listener | null = null;
  const unsubscribe = vi.fn();
  const client = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: initial } })),
      onAuthStateChange: vi.fn((callback: Listener) => {
        listener = callback;
        return { data: { subscription: { unsubscribe } } };
      }),
      signInWithOAuth: vi.fn(async () => ({ error: null as { message: string } | null })),
      signOut: vi.fn(async () => ({ error: null })),
    },
  };
  return {
    client: client as unknown as AuthClient,
    raw: client,
    unsubscribe,
    emit: (event: string, next: unknown) => listener?.(event, next),
  };
}

const auth = () => useAuthStore.getState();

beforeEach(() => {
  auth().disconnect();
  useAuthStore.setState(initialAuthState);
});

describe("connect", () => {
  it("says accounts are not available when there is no Supabase project", async () => {
    await auth().connect(null);
    expect(auth().status).toBe("unavailable");
    expect(auth().user).toBeNull();
  });

  it("starts as loading and then shows who is signed in", async () => {
    const fake = fakeClient(session("ada"));
    const connecting = auth().connect(fake.client);
    expect(auth().status).toBe("loading");
    await connecting;
    expect(auth().status).toBe("signedIn");
    expect(auth().user).toEqual({
      id: "ada",
      email: "ada@example.test",
      name: "Ada Lovelace",
      avatarUrl: "https://img.example/ada.png",
    });
    expect(auth().accessToken).toBe("token-for-ada");
  });

  it("says signed out when there is no session", async () => {
    await auth().connect(fakeClient(null).client);
    expect(auth().status).toBe("signedOut");
    expect(auth().accessToken).toBeNull();
  });

  it("falls back to the email name when the provider gave no name", async () => {
    const fake = fakeClient(session("grace", { user_metadata: {} }));
    await auth().connect(fake.client);
    expect(auth().user?.name).toBe("grace");
    expect(auth().user?.avatarUrl).toBeNull();
  });

  it("follows sign in, token refresh and sign out", async () => {
    const fake = fakeClient(null);
    await auth().connect(fake.client);
    fake.emit("SIGNED_IN", session("ada"));
    expect(auth().status).toBe("signedIn");
    fake.emit("TOKEN_REFRESHED", { ...session("ada"), access_token: "fresh-token" });
    expect(auth().accessToken).toBe("fresh-token");
    fake.emit("SIGNED_OUT", null);
    expect(auth().status).toBe("signedOut");
    expect(auth().user).toBeNull();
    expect(auth().accessToken).toBeNull();
  });

  it("does nothing when asked again to follow the client it already follows (two screens may both ask)", async () => {
    const fake = fakeClient(session("ada"));
    await auth().connect(fake.client);
    await auth().connect(fake.client);
    expect(fake.raw.auth.onAuthStateChange).toHaveBeenCalledTimes(1);
    expect(auth().status).toBe("signedIn");
  });

  it("stops listening to the old client when it is connected to another", async () => {
    const first = fakeClient(null);
    await auth().connect(first.client);
    await auth().connect(fakeClient(null).client);
    expect(first.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("copes with a client that can not read the session", async () => {
    const fake = fakeClient(null);
    fake.raw.auth.getSession.mockRejectedValueOnce(new Error("storage blocked"));
    await auth().connect(fake.client);
    expect(auth().status).toBe("signedOut");
  });
});

describe("signIn", () => {
  it("sends people to the provider and back to where they were going", async () => {
    const fake = fakeClient(null);
    await auth().connect(fake.client);
    await auth().signIn("github", "/join/abc", "https://rea.example");
    expect(fake.raw.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "github",
      options: { redirectTo: "https://rea.example/auth/callback?next=%2Fjoin%2Fabc" },
    });
  });

  it("works for Google too, and goes to the dashboard when no place was given", async () => {
    const fake = fakeClient(null);
    await auth().connect(fake.client);
    await auth().signIn("google", undefined, "https://rea.example");
    expect(fake.raw.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: "https://rea.example/auth/callback?next=%2Fboards" },
    });
  });

  it("will not send people to another website after signing in", async () => {
    const fake = fakeClient(null);
    await auth().connect(fake.client);
    await auth().signIn("github", "https://evil.example", "https://rea.example");
    const args = fake.raw.auth.signInWithOAuth.mock.calls[0] as unknown as [
      { options: { redirectTo: string } },
    ];
    expect(args[0].options.redirectTo).toBe("https://rea.example/auth/callback?next=%2Fboards");
  });

  it("keeps the message when the provider refuses", async () => {
    const fake = fakeClient(null);
    fake.raw.auth.signInWithOAuth.mockResolvedValueOnce({
      error: { message: "provider is not enabled" },
    });
    await auth().connect(fake.client);
    await auth().signIn("github", "/boards", "https://rea.example");
    expect(auth().error).toBe("provider is not enabled");
    expect(auth().status).toBe("signedOut");
  });

  it("does nothing without a Supabase project", async () => {
    await auth().connect(null);
    await expect(
      auth().signIn("github", "/boards", "https://rea.example"),
    ).resolves.toBeUndefined();
    expect(auth().status).toBe("unavailable");
  });
});

describe("signOut", () => {
  it("signs out and forgets the person", async () => {
    const fake = fakeClient(session("ada"));
    await auth().connect(fake.client);
    await auth().signOut();
    expect(fake.raw.auth.signOut).toHaveBeenCalledTimes(1);
    expect(auth().status).toBe("signedOut");
    expect(auth().user).toBeNull();
    expect(auth().accessToken).toBeNull();
  });
});

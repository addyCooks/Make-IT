import { describe, expect, it } from "vitest";
import { enabledProviders, friendlySignInError, shownProviders } from "./providers";

describe("enabledProviders", () => {
  it("reads which sign-in providers the project has switched on", () => {
    expect(enabledProviders({ external: { github: true, google: false, email: true } })).toEqual([
      "github",
    ]);
    expect(enabledProviders({ external: { github: false, google: true } })).toEqual(["google"]);
  });

  it("keeps GitHub first and Google second, whatever order the settings come in", () => {
    expect(enabledProviders({ external: { google: true, github: true } })).toEqual([
      "github",
      "google",
    ]);
  });

  it("says none when both are switched off", () => {
    expect(enabledProviders({ external: { github: false, google: false } })).toEqual([]);
  });

  it("ignores providers the app has no button for", () => {
    expect(enabledProviders({ external: { github: true, gitlab: true, apple: true } })).toEqual([
      "github",
    ]);
  });

  it("gives null when the settings can not tell (so the caller keeps both buttons)", () => {
    for (const settings of [
      undefined,
      null,
      "text",
      3,
      {},
      { external: null },
      { external: {} },
      { external: { email: true } },
    ]) {
      expect(enabledProviders(settings)).toBeNull();
    }
  });
});

describe("shownProviders", () => {
  it("shows both buttons when it could not be found out", () => {
    expect(shownProviders(null)).toEqual(["github", "google"]);
  });

  it("shows only what is switched on", () => {
    expect(shownProviders(["github"])).toEqual(["github"]);
    expect(shownProviders(["github", "google"])).toEqual(["github", "google"]);
    expect(shownProviders([])).toEqual([]);
  });
});

describe("friendlySignInError", () => {
  it("explains a provider that is not switched on, in plain words", () => {
    const text = friendlySignInError("Unsupported provider: provider is not enabled");
    expect(text).toMatch(/not switched on/i);
    expect(text).not.toMatch(/unsupported provider/i);
  });

  it("explains a redirect address that is not allowed", () => {
    expect(friendlySignInError("requested path is invalid")).toMatch(/address/i);
  });

  it("passes any other message through", () => {
    expect(friendlySignInError("Something else broke")).toBe("Something else broke");
  });

  it("never gives an empty message", () => {
    expect(friendlySignInError("").length).toBeGreaterThan(10);
  });
});

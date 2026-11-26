import { beforeEach, describe, expect, it } from "vitest";
import { initialMessageState, useMessageStore } from "./messageStore";

const store = () => useMessageStore.getState();

describe("messageStore", () => {
  beforeEach(() => {
    useMessageStore.setState(initialMessageState);
  });

  it("starts with no message", () => {
    expect(store().message).toBeNull();
  });

  it("shows a message with its kind and text", () => {
    store().show({ kind: "error", text: "Something went wrong" });
    expect(store().message).toMatchObject({ kind: "error", text: "Something went wrong" });
  });

  it("replaces the message that was showing", () => {
    store().show({ kind: "info", text: "first" });
    store().show({ kind: "error", text: "second" });
    expect(store().message?.text).toBe("second");
  });

  it("gives every message its own id, so the same text shown again counts as new", () => {
    store().show({ kind: "info", text: "same" });
    const first = store().message!.id;
    store().show({ kind: "info", text: "same" });
    expect(store().message!.id).not.toBe(first);
  });

  it("dismisses the message", () => {
    store().show({ kind: "info", text: "hi" });
    store().dismiss();
    expect(store().message).toBeNull();
  });

  it("dismisses a message only when it has the given tag (so a saved board clears an old save error, not an import error)", () => {
    store().show({ kind: "error", text: "could not save", tag: "save" });
    store().dismissTag("import");
    expect(store().message).not.toBeNull();
    store().dismissTag("save");
    expect(store().message).toBeNull();

    store().show({ kind: "error", text: "bad file", tag: "import" });
    store().dismissTag("save");
    expect(store().message?.text).toBe("bad file");
  });
});

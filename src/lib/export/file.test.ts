import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { DEFAULT_STYLE } from "@/lib/style/properties";
import { FILE_VERSION, parseScene, serializeScene } from "./file";

const rect = (id: string, props: Partial<SceneElement> = {}) =>
  createElement("rectangle", { id, x: 10, y: 20, width: 100, height: 50, ...props });
const line = createElement("line", {
  id: "l",
  x: 0,
  y: 0,
  width: 20,
  height: 10,
  points: [
    { x: 0, y: 0 },
    { x: 20, y: 10 },
  ],
});
const text = createElement("text", {
  id: "t",
  x: 5,
  y: 5,
  width: 40,
  height: 25,
  text: "hi\nthere",
});

/** A file as text, built by hand so a test can break one part of it. */
const file = (changes: Record<string, unknown> = {}) =>
  JSON.stringify({ type: "makeit", version: FILE_VERSION, elements: [rect("a")], ...changes });

const errorOf = (text: string) => {
  const result = parseScene(text);
  return result.ok ? null : result.error;
};

describe("serializeScene and parseScene", () => {
  it("saves a scene as text that reads back as the same elements", () => {
    const elements = [rect("a", { strokeColor: "#e03131", angle: 0.5 }), line, text];
    const result = parseScene(serializeScene(elements));
    expect(result.ok && result.elements).toEqual(elements);
  });

  it("leaves out deleted elements", () => {
    const text1 = serializeScene([rect("a"), rect("gone", { isDeleted: true }), rect("b")]);
    const result = parseScene(text1);
    expect(result.ok && result.elements.map((e) => e.id)).toEqual(["a", "b"]);
    expect(text1).not.toContain("gone");
  });

  it("marks the file with its kind, its version and when it was made", () => {
    const data = JSON.parse(serializeScene([rect("a")], { now: new Date("2026-01-02T03:04:05Z") }));
    expect(data).toMatchObject({
      type: "makeit",
      version: FILE_VERSION,
      exportedAt: "2026-01-02T03:04:05.000Z",
    });
  });

  it("still opens a file saved before the app was called Make IT (it says type rea)", () => {
    const old = parseScene(file({ type: "rea" }));
    expect(old.ok && old.elements.map((e) => e.id)).toEqual(["a"]);
  });

  it("can save an empty board", () => {
    const result = parseScene(serializeScene([]));
    expect(result.ok && result.elements).toEqual([]);
  });

  it("drops deleted elements when reading a file that has some", () => {
    const result = parseScene(file({ elements: [rect("a"), rect("x", { isDeleted: true })] }));
    expect(result.ok && result.elements.map((e) => e.id)).toEqual(["a"]);
  });

  it("ignores extra fields it does not know", () => {
    const result = parseScene(
      file({ somethingNew: 42, elements: [{ ...rect("a"), extra: true }] }),
    );
    expect(result.ok).toBe(true);
  });

  describe("the view and the style (saved by autosave)", () => {
    const appState = {
      viewport: { x: -120.5, y: 40, zoom: 1.5 },
      gridEnabled: false,
      lastStyle: { ...DEFAULT_STYLE, strokeColor: "#e03131", strokeWidth: 4 },
    };

    it("comes back when it was saved", () => {
      const result = parseScene(serializeScene([rect("a")], { appState }));
      expect(result.ok && result.appState).toEqual(appState);
    });

    it("is null when the file has none", () => {
      const result = parseScene(serializeScene([rect("a")]));
      expect(result.ok && result.appState).toBeNull();
    });

    it("is dropped piece by piece when it is damaged, without refusing the file", () => {
      const result = parseScene(
        file({
          appState: {
            viewport: { x: "left", y: 0, zoom: 1 },
            gridEnabled: "yes",
            lastStyle: {
              strokeColor: "#12ab34",
              fillStyle: "sparkly",
              strokeWidth: "fat",
              opacity: 50,
            },
          },
        }),
      );
      expect(result.ok).toBe(true);
      expect(result.ok && result.appState).toEqual({
        lastStyle: { strokeColor: "#12ab34", opacity: 50 },
      });
    });

    it("keeps the zoom inside the allowed range", () => {
      const result = parseScene(file({ appState: { viewport: { x: 0, y: 0, zoom: 500 } } }));
      expect(result.ok && result.appState).toBeNull();
    });
  });

  describe("friendly errors", () => {
    it("for text that is not JSON at all", () => {
      expect(errorOf("hello")).toMatch(/isn't a Make IT board/i);
      expect(errorOf("")).toMatch(/isn't a Make IT board/i);
      expect(errorOf('{"type": "makeit", ')).toMatch(/damaged|valid/i);
    });

    it("for JSON that is not a Make IT file", () => {
      expect(errorOf("[1, 2, 3]")).toMatch(/isn't a Make IT board/i);
      expect(errorOf('{"type":"excalidraw","version":2,"elements":[]}')).toMatch(
        /isn't a Make IT board/i,
      );
      expect(errorOf("null")).toMatch(/isn't a Make IT board/i);
    });

    it("never calls the app REA, and says the new file ending", () => {
      const messages = [
        errorOf("hello"),
        errorOf(file({ version: FILE_VERSION + 1 })),
        errorOf(file({ version: "one" })),
        errorOf(file({ elements: undefined })),
      ];
      for (const message of messages) expect(message).not.toMatch(/\bREA\b/);
      expect(errorOf("[1, 2, 3]")).toContain(".makeit"); // valid JSON that is not a board
    });

    it("for a file from a newer version of Make IT", () => {
      const message = errorOf(file({ version: FILE_VERSION + 1 }));
      expect(message).toMatch(/newer version/i);
      expect(message).toContain(String(FILE_VERSION + 1));
    });

    it("for a file with no usable version", () => {
      expect(errorOf(file({ version: "one" }))).toMatch(/version/i);
      expect(errorOf(file({ version: 0 }))).toMatch(/version/i);
    });

    it("for a file with no list of elements", () => {
      expect(errorOf(file({ elements: undefined }))).toMatch(/list of elements/i);
      expect(errorOf(file({ elements: {} }))).toMatch(/list of elements/i);
    });

    it("for a broken element, saying which one and what is wrong", () => {
      const message = errorOf(
        file({ elements: [rect("a"), rect("b"), { ...rect("c"), x: "left" }] }),
      );
      expect(message).toMatch(/element 3/i);
      expect(message).toMatch(/rectangle/);
      expect(message).toMatch(/x must be a number/);
    });

    it("for an element that is not even an object", () => {
      expect(errorOf(file({ elements: [rect("a"), 7] }))).toMatch(/element 2/i);
    });

    it("for two elements with the same id", () => {
      const message = errorOf(file({ elements: [rect("same"), rect("b"), rect("same")] }));
      expect(message).toMatch(/same id/i);
      expect(message).toContain("same");
    });

    it("never throws, whatever it is given", () => {
      for (const junk of ["{", "}", "[[[", '"text"', "123", "true", "\u0000", "{}"]) {
        expect(() => parseScene(junk)).not.toThrow();
      }
    });
  });
});

import * as Y from "yjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "@/lib/elements/create";
import { DEFAULT_STYLE } from "@/lib/style/properties";
import { initialHistoryState, selectCanUndo, useHistoryStore } from "./historyStore";
import { initialSceneState, sceneBinding, useSceneStore } from "./sceneStore";
import { applyStyle } from "./styleActions";
import { initialUiState, useUiStore } from "./uiStore";

const measure = (text: string, font: string) => text.length * Number.parseFloat(font) * 0.5;
const scene = () => useSceneStore.getState();
const ui = () => useUiStore.getState();
const history = () => useHistoryStore.getState();
const byId = (id: string) => scene().elements.find((e) => e.id === id)!;
const rect = (id: string) => createElement("rectangle", { id, x: 0, y: 0, width: 50, height: 50 });

describe("applyStyle", () => {
  beforeEach(() => {
    sceneBinding.attach(new Y.Doc()); // a new document, so a new, empty history
    useSceneStore.setState(initialSceneState);
    useUiStore.setState(initialUiState);
    useHistoryStore.setState(initialHistoryState);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("changes every selected element and leaves the others alone", () => {
    scene().addElements([rect("a"), rect("b"), rect("c")]);
    ui().setSelection(["a", "b"]);
    applyStyle({ strokeColor: "#e03131" }, measure);
    expect(byId("a").strokeColor).toBe("#e03131");
    expect(byId("b").strokeColor).toBe("#e03131");
    expect(byId("c").strokeColor).toBe(DEFAULT_STYLE.strokeColor);
  });

  it("remembers the style for the next shape", () => {
    scene().addElement(rect("a"));
    ui().setSelection(["a"]);
    applyStyle({ backgroundColor: "#a5d8ff", fillStyle: "hachure" }, measure);
    expect(ui().lastStyle).toMatchObject({ backgroundColor: "#a5d8ff", fillStyle: "hachure" });
  });

  it("with nothing selected it only sets the style for the next shape", () => {
    scene().addElement(rect("a"));
    applyStyle({ strokeWidth: 4 }, measure);
    expect(ui().lastStyle.strokeWidth).toBe(4);
    expect(byId("a").strokeWidth).toBe(DEFAULT_STYLE.strokeWidth);
    expect(selectCanUndo(history())).toBe(false); // nothing in the drawing changed
  });

  it("is one undo step, even for several elements and several settings", () => {
    scene().addElements([rect("a"), rect("b")]);
    ui().setSelection(["a", "b"]);
    applyStyle({ strokeColor: "#2f9e44", opacity: 60 }, measure);

    history().undo();
    expect(byId("a")).toMatchObject({ strokeColor: DEFAULT_STYLE.strokeColor, opacity: 100 });
    expect(byId("b")).toMatchObject({ strokeColor: DEFAULT_STYLE.strokeColor, opacity: 100 });
    expect(selectCanUndo(history())).toBe(false);
    history().redo();
    expect(byId("a")).toMatchObject({ strokeColor: "#2f9e44", opacity: 60 });
  });

  it("records no step when the elements already have that style", () => {
    scene().addElement(rect("a"));
    ui().setSelection(["a"]);
    applyStyle({ strokeColor: DEFAULT_STYLE.strokeColor }, measure);
    expect(selectCanUndo(history())).toBe(false);
  });

  it("joins the quick changes of a dragged opacity slider into one step", () => {
    vi.useFakeTimers();
    vi.setSystemTime(5_000);
    scene().addElement(rect("a"));
    ui().setSelection(["a"]);
    for (const opacity of [90, 80, 70, 60, 50]) {
      applyStyle({ opacity }, measure);
      vi.advanceTimersByTime(30);
    }
    expect(byId("a").opacity).toBe(50);
    history().undo();
    expect(byId("a").opacity).toBe(100);
    expect(selectCanUndo(history())).toBe(false);
  });

  it("ignores selected elements that are deleted", () => {
    scene().addElements([rect("a"), rect("b")]);
    ui().setSelection(["a", "b"]);
    scene().deleteElement("b");
    applyStyle({ strokeColor: "#e03131" }, measure);
    expect(byId("a").strokeColor).toBe("#e03131");
    expect(byId("b").strokeColor).toBe(DEFAULT_STYLE.strokeColor);
  });

  it("makes a text box fit when its font size changes", () => {
    scene().addElement(
      createElement("text", { id: "t", x: 0, y: 0, text: "hello", width: 50, height: 25 }),
    );
    ui().setSelection(["t"]);
    applyStyle({ fontSize: 40 }, measure);
    expect(byId("t")).toMatchObject({ fontSize: 40, width: 100, height: 50 });
  });
});

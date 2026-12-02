import * as Y from "yjs";
import { beforeEach, describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { PASTEL_COLORS, PASTEL_NAMES } from "@/lib/style/palette";
import { initialHistoryState, selectCanUndo, useHistoryStore } from "./historyStore";
import { initialSceneState, sceneBinding, useSceneStore } from "./sceneStore";
import { applyRandomFill, applyStyle } from "./styleActions";
import { initialUiState, useUiStore } from "./uiStore";

const measure = (text: string, font: string) => text.length * Number.parseFloat(font) * 0.5;
const scene = () => useSceneStore.getState();
const ui = () => useUiStore.getState();
const history = () => useHistoryStore.getState();
const byId = (id: string) => scene().elements.find((e) => e.id === id)!;
const shape = (id: string, type: "rectangle" | "arrow" | "text" = "rectangle") =>
  createElement(type, { id, x: 0, y: 0, width: 50, height: 50 });
const PASTELS: string[] = PASTEL_NAMES.map((name) => PASTEL_COLORS[name]);

/** A small, repeatable "random" generator, so the tests give the same answer every time. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

beforeEach(() => {
  sceneBinding.attach(new Y.Doc());
  useSceneStore.setState(initialSceneState);
  useUiStore.setState(initialUiState);
  useHistoryStore.setState(initialHistoryState);
});

describe("the random fill setting", () => {
  it("starts on, with no pastel remembered", () => {
    expect(ui().randomFill).toBe(true);
    expect(ui().lastPastel).toBeNull();
  });

  it("can be switched, and remembers the last pastel it gave", () => {
    ui().setRandomFill(false);
    expect(ui().randomFill).toBe(false);
    ui().rememberPastel("green");
    expect(ui().lastPastel).toBe("green");
  });
});

describe("choosing a colour switches the random fill off", () => {
  it("a background colour does: the next shapes take that colour", () => {
    applyStyle({ backgroundColor: "#bfe0fd" }, measure);
    expect(ui().randomFill).toBe(false);
    expect(ui().lastStyle.backgroundColor).toBe("#bfe0fd");
  });

  it("'none' does too", () => {
    applyStyle({ backgroundColor: "transparent" }, measure);
    expect(ui().randomFill).toBe(false);
  });

  it("other settings leave it on", () => {
    applyStyle({ strokeColor: "#e03131", strokeWidth: 4 }, measure);
    expect(ui().randomFill).toBe(true);
  });
});

describe("applyRandomFill (the Random swatch)", () => {
  it("switches the random fill back on", () => {
    ui().setRandomFill(false);
    applyRandomFill();
    expect(ui().randomFill).toBe(true);
  });

  it("gives each selected shape a solid pastel, with neighbours different", () => {
    scene().addElements(["a", "b", "c", "d", "e"].map((id) => shape(id)));
    ui().setSelection(["a", "b", "c", "d", "e"]);
    applyRandomFill(seeded(3));
    const colours = ["a", "b", "c", "d", "e"].map((id) => byId(id).backgroundColor);
    for (const colour of colours) expect(PASTELS).toContain(colour);
    for (let i = 1; i < colours.length; i++) expect(colours[i]).not.toBe(colours[i - 1]);
    expect(byId("a")).toMatchObject({ fillStyle: "solid" });
  });

  it("leaves a selected arrow and a selected text alone", () => {
    scene().addElements([shape("r"), shape("a", "arrow"), shape("t", "text")]);
    ui().setSelection(["r", "a", "t"]);
    applyRandomFill(seeded(1));
    expect(PASTELS).toContain(byId("r").backgroundColor);
    expect(byId("a").backgroundColor).toBe("transparent");
    expect(byId("t").backgroundColor).toBe("transparent");
  });

  it("is one undo step for all the shapes", () => {
    scene().addElements([shape("a"), shape("b"), shape("c")]);
    ui().setSelection(["a", "b", "c"]);
    applyRandomFill(seeded(9));
    history().undo();
    for (const id of ["a", "b", "c"]) expect(byId(id).backgroundColor).toBe("transparent");
    expect(selectCanUndo(history())).toBe(false);
    history().redo();
    expect(PASTELS).toContain(byId("b").backgroundColor);
  });

  it("with nothing selected it changes no shape and records no step", () => {
    scene().addElement(shape("a"));
    applyRandomFill(seeded(2));
    expect(byId("a").backgroundColor).toBe("transparent");
    expect(selectCanUndo(history())).toBe(false);
    expect(ui().randomFill).toBe(true);
  });

  it("remembers the last pastel it gave, so the next new shape differs from it", () => {
    scene().addElements([shape("a"), shape("b")]);
    ui().setSelection(["a", "b"]);
    applyRandomFill(seeded(5));
    const last = PASTEL_NAMES.find((name) => PASTEL_COLORS[name] === byId("b").backgroundColor);
    expect(ui().lastPastel).toBe(last);
  });
});

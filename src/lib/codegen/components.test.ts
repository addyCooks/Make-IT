import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { readComponentTree, type ComponentTree } from "./components";
import { arrow, box, type Box } from "./fixtures";

const scene = (...parts: (SceneElement | Box)[]): SceneElement[] =>
  parts.flatMap((part) => ("elements" in part ? part.elements : [part]));

function treeOf(elements: SceneElement[]): ComponentTree {
  const { tree, problems } = readComponentTree(elements);
  if (!tree) throw new Error(problems.map((p) => p.message).join(" | "));
  return tree;
}

const messages = (elements: SceneElement[], level?: "error" | "warning") =>
  readComponentTree(elements)
    .problems.filter((p) => !level || p.level === level)
    .map((p) => p.message);

/** App -> Header -> Logo, and App -> Footer. */
function example() {
  const app = box(300, 0, ["App"], { width: 120 });
  const header = box(0, 200, ["Header"], { width: 120 });
  const footer = box(600, 200, ["Footer"], { width: 120 });
  const logo = box(0, 400, ["Logo"], { width: 120 });
  return {
    app,
    header,
    footer,
    logo,
    elements: scene(
      app,
      header,
      footer,
      logo,
      arrow(app.rect, header.rect),
      arrow(app.rect, footer.rect),
      arrow(header.rect, logo.rect),
    ),
  };
}

describe("readComponentTree", () => {
  it("reads the boxes as components and the arrows as 'renders'", () => {
    const tree = treeOf(example().elements);
    expect(tree.components.map((c) => c.name)).toEqual(["App", "Header", "Footer", "Logo"]);
    expect(tree.components.find((c) => c.name === "App")).toMatchObject({
      children: ["Header", "Footer"],
      parents: [],
    });
    expect(tree.components.find((c) => c.name === "Logo")).toMatchObject({
      children: [],
      parents: ["Header"],
    });
    expect(tree.roots).toEqual(["App"]);
  });

  it("orders the children from left to right, whatever order the arrows were drawn in", () => {
    const app = box(300, 0, ["App"]);
    const left = box(0, 200, ["Left"]);
    const middle = box(300, 200, ["Middle"]);
    const right = box(600, 200, ["Right"]);
    const tree = treeOf(
      scene(
        app,
        right,
        left,
        middle,
        arrow(app.rect, middle.rect),
        arrow(app.rect, right.rect),
        arrow(app.rect, left.rect),
      ),
    );
    expect(tree.components.find((c) => c.name === "App")?.children).toEqual([
      "Left",
      "Middle",
      "Right",
    ]);
  });

  it("has several roots when several components are not rendered by anything", () => {
    const a = box(0, 0, ["Home"]);
    const b = box(400, 0, ["Settings"]);
    const child = box(0, 200, ["Card"]);
    const tree = treeOf(scene(a, b, child, arrow(a.rect, child.rect), arrow(b.rect, child.rect)));
    expect(tree.roots).toEqual(["Home", "Settings"]);
  });

  it("makes a name that works in code: Pascal case, from the first line only", () => {
    const a = box(0, 0, ["user card", "shows the avatar", "and the name"]);
    const b = box(400, 0, ["nav-bar"]);
    const tree = treeOf(scene(a, b, arrow(a.rect, b.rect)));
    expect(tree.components.map((c) => c.name)).toEqual(["UserCard", "NavBar"]);
    expect(tree.components[0].label).toBe("user card");
  });

  it("counts boxes with the same name as one component, rendered in several places", () => {
    const header = box(0, 200, ["Header"]);
    const footer = box(400, 200, ["Footer"]);
    const buttonOne = box(0, 400, ["Button"]);
    const buttonTwo = box(400, 400, ["button"]); // the same one, drawn again
    const app = box(200, 0, ["App"]);
    const tree = treeOf(
      scene(
        app,
        header,
        footer,
        buttonOne,
        buttonTwo,
        arrow(app.rect, header.rect),
        arrow(app.rect, footer.rect),
        arrow(header.rect, buttonOne.rect),
        arrow(footer.rect, buttonTwo.rect),
      ),
    );
    expect(tree.components.map((c) => c.name)).toEqual(["App", "Header", "Footer", "Button"]);
    const button = tree.components.find((c) => c.name === "Button")!;
    expect(button.parents).toEqual(["Header", "Footer"]);
    expect(button.blockIds).toEqual([buttonOne.rect.id, buttonTwo.rect.id]);
  });

  it("counts two arrows between the same two components once", () => {
    const a = box(0, 0, ["A"]);
    const b = box(400, 0, ["B"]);
    const tree = treeOf(scene(a, b, arrow(a.rect, b.rect), arrow(a.rect, b.rect)));
    expect(tree.components[0].children).toEqual(["B"]);
    expect(tree.components[1].parents).toEqual(["A"]);
  });

  it("is an empty tree, with nothing to say, for an empty board", () => {
    expect(readComponentTree([])).toEqual({ tree: { components: [], roots: [] }, problems: [] });
  });
});

describe("readComponentTree: mistakes", () => {
  it("needs a name that can be made into a component name", () => {
    const a = box(0, 0, ["!!!"]);
    const b = box(400, 0, ["3D viewer"]);
    const { tree, problems } = readComponentTree(scene(a, b));
    expect(tree).toBeNull();
    expect(problems.map((p) => p.message)).toEqual([
      '"!!!" can not be a component name: use letters and digits, starting with a letter.',
      '"3D viewer" can not be a component name: use letters and digits, starting with a letter.',
    ]);
    expect(problems[0].elementIds).toEqual([a.rect.id]);
  });

  it("does not allow a component to render itself, directly or round a ring", () => {
    const a = box(0, 0, ["A"]);
    expect(messages(scene(a, arrow(a.rect, a.rect)), "error")).toEqual([
      '"A" has an arrow to itself, so it would render itself for ever.',
    ]);

    const x = box(0, 0, ["X"]);
    const y = box(400, 0, ["Y"]);
    const z = box(800, 0, ["Z"]);
    const ring = scene(
      x,
      y,
      z,
      arrow(x.rect, y.rect),
      arrow(y.rect, z.rect),
      arrow(z.rect, x.rect),
    );
    const { tree, problems } = readComponentTree(ring);
    expect(tree).toBeNull();
    expect(problems).toHaveLength(1);
    expect(problems[0].message).toBe(
      "X renders Y, Y renders Z and Z renders X again: components can not render each other round a ring.",
    );
    expect(problems[0].elementIds).toEqual([x.rect.id, y.rect.id, z.rect.id]);
  });

  it("reports an arrow that is not connected, and makes no tree", () => {
    const { elements, header, app } = example();
    const loose = arrow(app.rect, header.rect, { unbound: "end" });
    const { tree, problems } = readComponentTree([...elements, loose]);
    expect(tree).toBeNull();
    expect(problems.map((p) => p.message)).toEqual([
      "An arrow does not end on a component. Drag its end onto a component so it sticks.",
    ]);
  });

  it("warns about a component that is not connected to anything, but still makes the tree", () => {
    const { elements } = example();
    const lonely = box(900, 600, ["Lonely"]);
    const { tree, problems } = readComponentTree([...elements, ...lonely.elements]);
    expect(tree?.components).toHaveLength(5);
    expect(problems).toEqual([
      {
        level: "warning",
        message: '"Lonely" is not connected to any other component.',
        elementIds: [lonely.rect.id],
      },
    ]);
  });

  it("does not warn about a single component on its own", () => {
    expect(readComponentTree(scene(box(0, 0, ["App"]))).problems).toEqual([]);
  });

  it("does not allow a component called Shared next to the folder for shared components", () => {
    const a = box(0, 0, ["A"]);
    const b = box(400, 0, ["B"]);
    const s = box(200, 200, ["shared"]);
    const c = box(200, 400, ["C"]);
    const elements = scene(
      a,
      b,
      s,
      c,
      arrow(a.rect, c.rect),
      arrow(b.rect, c.rect),
      arrow(a.rect, s.rect),
    );
    expect(messages(elements, "error")).toEqual([
      "A component called Shared would clash with the shared folder, which holds components that are used in more than one place. Give it another name.",
    ]);
    // without a shared component there is no such folder, so the name is fine
    expect(readComponentTree(scene(a, s, arrow(a.rect, s.rect))).tree).not.toBeNull();
  });

  it("passes the warning about empty rectangles on", () => {
    const empty = createElement("rectangle", { x: 900, y: 900, width: 40, height: 40 });
    const { problems } = readComponentTree([...example().elements, empty]);
    expect(problems.map((p) => p.message)).toEqual([
      "A rectangle has no text, so it is not a component. It is left out.",
    ]);
  });
});

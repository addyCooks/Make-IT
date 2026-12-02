import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { toAbsolutePoints } from "@/lib/elements/linear";
import type { LinearElement, SceneElement } from "@/lib/elements/types";
import { serializeScene } from "@/lib/export/file";
import { ToolError } from "../errors";
import { createFileAccess, type FileAccess } from "../files";
import { readGraph } from "../graph/read";
import { createBoard } from "./createBoard";
import { updateNode } from "./updateNode";

let folder: string;
let access: FileAccess;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "makeit-update-"));
  access = await createFileAccess(folder);
  await createBoard.execute(access, {
    path: "shop.makeit",
    nodes: [
      { id: "web", label: "Web app" },
      { id: "api", label: "API" },
      { id: "db", label: "Database", kind: "diamond" },
      { id: "todo", label: "Add caching", kind: "note" },
    ],
    edges: [
      { from: "web", to: "api", label: "HTTPS" },
      { from: "api", to: "db", label: "SQL" },
    ],
  });
});
afterEach(() => rm(folder, { recursive: true, force: true }));

const board = () => access.readBoard("shop.makeit");
const get = async (id: string) => (await board()).find((element) => element.id === id)!;
const update = (input: object) => updateNode.execute(access, { path: "shop.makeit", ...input });
const refused = async (input: object) => {
  const error = await update(input).then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(ToolError);
  return (error as ToolError).message;
};
const middle = (element: SceneElement) => ({
  x: element.x + element.width / 2,
  y: element.y + element.height / 2,
});

describe("update_node: the words", () => {
  it("changes what is written, keeping the id and the arrows", async () => {
    await update({ id: "api", label: "Orders API" });
    const graph = readGraph(await board());
    expect(graph.nodes.find((n) => n.id === "api")?.label).toBe("Orders API");
    expect(graph.edges.map((e) => [e.from, e.to, e.label])).toEqual([
      ["web", "api", "HTTPS"],
      ["api", "db", "SQL"],
    ]);
  });

  it("keeps the words in the middle of the shape", async () => {
    await update({ id: "api", label: "Orders API" });
    const shape = await get("api");
    const words = await get("api:label");
    expect(middle(words).x).toBeCloseTo(middle(shape).x, 0);
    expect(middle(words).y).toBeCloseTo(middle(shape).y, 0);
  });

  it("makes the shape bigger when the new words do not fit, and the arrows follow its outline", async () => {
    const before = await get("api");
    await update({ id: "api", label: "The public API gateway that every client talks to" });
    const after = await get("api");
    expect(after.width).toBeGreaterThan(before.width);
    expect(middle(after).x).toBeCloseTo(middle(before).x, 0);
    const arrow = (await get("web>api")) as LinearElement;
    const points = toAbsolutePoints(arrow);
    const end = points[points.length - 1];
    expect(Math.abs(end.x - after.x)).toBeLessThanOrEqual(8);
  });

  it("never makes a shape smaller", async () => {
    await update({ id: "db", label: "DB" });
    const after = await get("db");
    expect(after.width).toBeGreaterThanOrEqual((await get("api")).width);
    expect(readGraph(await board()).nodes.find((n) => n.id === "db")?.label).toBe("DB");
  });

  it("keeps the words along an arrow with their arrow when the box grows", async () => {
    await update({ id: "api", label: "The public API gateway that every client talks to" });
    const graph = readGraph(await board());
    expect(graph.edges.map((e) => e.label)).toEqual(["HTTPS", "SQL"]);
    const arrow = (await get("web>api")) as LinearElement;
    const words = await get("web>api:label");
    const points = toAbsolutePoints(arrow);
    const distance = Math.min(
      ...points.slice(1).map((p, i) => {
        const a = points[i];
        const t = Math.max(
          0,
          Math.min(
            1,
            ((middle(words).x - a.x) * (p.x - a.x) + (middle(words).y - a.y) * (p.y - a.y)) /
              ((p.x - a.x) ** 2 + (p.y - a.y) ** 2 || 1),
          ),
        );
        return Math.hypot(
          middle(words).x - (a.x + t * (p.x - a.x)),
          middle(words).y - (a.y + t * (p.y - a.y)),
        );
      }),
    );
    expect(distance).toBeLessThan(40);
  });

  it("changes the words of a sticky note", async () => {
    await update({ id: "todo", label: "Add a cache in front of the database" });
    expect(readGraph(await board()).nodes.find((n) => n.id === "todo")?.label).toBe(
      "Add a cache in front of the database",
    );
  });
});

describe("update_node: the kind", () => {
  it("turns a box into a diamond, in the same place, with the same id and arrows", async () => {
    const before = await get("api");
    await update({ id: "api", kind: "diamond" });
    const after = await get("api");
    expect(after.type).toBe("diamond");
    expect(middle(after).x).toBeCloseTo(middle(before).x, 0);
    expect(middle(after).y).toBeCloseTo(middle(before).y, 0);
    expect(after.width).toBeGreaterThanOrEqual(150);
    const graph = readGraph(await board());
    expect(graph.nodes.find((n) => n.id === "api")).toMatchObject({
      kind: "diamond",
      label: "API",
    });
    expect(graph.edges).toHaveLength(2);
  });

  it("turns a box into a sticky note: its words move onto the paper", async () => {
    await update({ id: "api", kind: "note" });
    const ids = (await board()).map((element) => element.id);
    expect(ids).not.toContain("api:label");
    expect(await get("api")).toMatchObject({ type: "sticky", text: "API" });
    expect(readGraph(await board()).edges).toHaveLength(2);
  });

  it("turns a sticky note into a shape with its words written in it", async () => {
    await update({ id: "todo", kind: "ellipse" });
    expect((await get("todo")).type).toBe("ellipse");
    const graph = readGraph(await board());
    expect(graph.nodes.find((n) => n.id === "todo")).toMatchObject({
      kind: "ellipse",
      label: "Add caching",
    });
  });

  it("changes the words and the kind in one go", async () => {
    await update({ id: "web", label: "Mobile app", kind: "ellipse" });
    expect(readGraph(await board()).nodes.find((n) => n.id === "web")).toMatchObject({
      kind: "ellipse",
      label: "Mobile app",
    });
  });
});

describe("update_node: care", () => {
  it("leaves boxes that have nothing to do with the change exactly as they were", async () => {
    const before = await board();
    await update({ id: "api", label: "Orders API", kind: "ellipse" });
    const after = await board();
    for (const id of ["web", "web:label", "db", "db:label", "todo"]) {
      expect(after.find((e) => e.id === id)).toEqual(before.find((e) => e.id === id));
    }
  });

  it("says what changed", async () => {
    const text = await update({ id: "api", label: "Orders API", kind: "ellipse" });
    expect(text).toMatch(/Updated 'api'/);
    expect(text).toMatch(/words/);
    expect(text).toMatch(/kind/);
  });

  it("asks for something to change", async () => {
    expect(await refused({ id: "api" })).toMatch(/label.*kind|kind.*label/);
  });

  it("does not write when nothing would change", async () => {
    const before = await readFile(join(folder, "shop.makeit"), "utf8");
    const text = await update({ id: "api", label: "API", kind: "box" });
    expect(text).toMatch(/Nothing changed/);
    expect(await readFile(join(folder, "shop.makeit"), "utf8")).toBe(before);
  });

  it("refuses a node that is not there, with a hint", async () => {
    expect(await refused({ id: "apii", label: "x" })).toMatch(/Did you mean 'api'\?/);
  });

  it("refuses an empty label, and a kind that does not exist", async () => {
    expect(await refused({ id: "api", label: "  " })).toMatch(/label/);
    expect(await refused({ id: "api", kind: "circle" })).toMatch(/kind/);
  });

  it("works on a box drawn by hand with several texts typed in it", async () => {
    const box = createElement("rectangle", { id: "b1", x: 0, y: 0, width: 200, height: 100 });
    const one = createElement("text", {
      id: "t1",
      text: "users",
      x: 20,
      y: 10,
      width: 60,
      height: 25,
    });
    const two = createElement("text", {
      id: "t2",
      text: "email",
      x: 20,
      y: 50,
      width: 60,
      height: 25,
    });
    await writeFile(join(folder, "hand.makeit"), serializeScene([box, one, two]));
    await updateNode.execute(access, { path: "hand.makeit", id: "b1", label: "accounts" });
    const after = await access.readBoard("hand.makeit");
    expect(after.map((e) => e.id)).toEqual(["b1", "t1"]);
    expect(readGraph(after).nodes[0].label).toBe("accounts");
  });

  it("changes the words of a text that an arrow sticks to, but not its kind", async () => {
    const box = createElement("rectangle", { id: "b1", x: 400, y: 0, width: 160, height: 80 });
    const free = createElement("text", {
      id: "free",
      text: "Client",
      x: 0,
      y: 20,
      width: 80,
      height: 25,
    });
    const arrow = createElement("arrow", {
      id: "a1",
      x: 80,
      y: 32,
      width: 320,
      height: 8,
      points: [
        { x: 0, y: 0 },
        { x: 320, y: 8 },
      ],
      startBinding: { elementId: "free" },
      endBinding: { elementId: "b1" },
    });
    await writeFile(join(folder, "hand.makeit"), serializeScene([box, free, arrow]));
    await updateNode.execute(access, { path: "hand.makeit", id: "free", label: "Browser" });
    expect(
      readGraph(await access.readBoard("hand.makeit")).nodes.find((n) => n.id === "free")?.label,
    ).toBe("Browser");
    const error = await updateNode
      .execute(access, { path: "hand.makeit", id: "free", kind: "box" })
      .then(
        () => null,
        (caught: unknown) => caught,
      );
    expect(error).toBeInstanceOf(ToolError);
    expect((error as ToolError).message).toMatch(/plain text/);
  });

  it("has a description that says what can be changed", () => {
    expect(updateNode.name).toBe("update_node");
    expect(updateNode.readOnly).toBe(false);
    expect(updateNode.description).toMatch(/label/);
    expect(updateNode.description).toMatch(/kind/);
  });
});

describe("update_node: room", () => {
  const overlaps = (a: SceneElement, b: SceneElement) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  const shapesOf = (elements: SceneElement[]) =>
    elements.filter((e) => ["rectangle", "diamond", "ellipse", "sticky"].includes(e.type));

  it("never lets a bigger box run into its neighbours: the words are wrapped to the room there is", async () => {
    const text = await update({
      id: "api",
      label: "The public API gateway that every client talks to",
    });
    const shapes = shapesOf(await board());
    for (let i = 0; i < shapes.length; i++) {
      for (let j = i + 1; j < shapes.length; j++)
        expect(overlaps(shapes[i], shapes[j])).toBe(false);
    }
    expect(readGraph(await board()).nodes.find((n) => n.id === "api")?.label).toMatch(/gateway/);
    expect(text).not.toMatch(/may not fit/);
  });

  it("keeps the words of every arrow with its arrow after a big change", async () => {
    await update({ id: "api", label: "The public API gateway that every client talks to" });
    expect(readGraph(await board()).edges.map((e) => e.label)).toEqual(["HTTPS", "SQL"]);
  });

  it("warns when the words can not fit without running into another box", async () => {
    const boxes = [0, 1, 2].map((i) =>
      createElement("rectangle", { id: `b${i}`, x: i * 130, y: 0, width: 120, height: 60 }),
    );
    const words = boxes.map((box, i) =>
      createElement("text", {
        id: `w${i}`,
        text: `B${i}`,
        x: box.x + 40,
        y: 18,
        width: 40,
        height: 25,
      }),
    );
    const wall = [-1, 1].map((side) =>
      createElement("rectangle", { id: `wall${side}`, x: 0, y: side * 90, width: 380, height: 60 }),
    );
    await writeFile(join(folder, "tight.makeit"), serializeScene([...boxes, ...words, ...wall]));
    const text = await updateNode.execute(access, {
      path: "tight.makeit",
      id: "b1",
      label: "A label that is far too long for the little room this box has",
    });
    expect(text).toMatch(/may not fit/);
    const shapes = shapesOf(await access.readBoard("tight.makeit"));
    for (let i = 0; i < shapes.length; i++) {
      for (let j = i + 1; j < shapes.length; j++)
        expect(overlaps(shapes[i], shapes[j])).toBe(false);
    }
  });
});

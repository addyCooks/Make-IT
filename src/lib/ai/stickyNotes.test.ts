import { describe, expect, it } from "vitest";
import { arrow, box } from "@/lib/codegen/fixtures";
import { createElement } from "@/lib/elements/create";
import type { SceneElement } from "@/lib/elements/types";
import { describeDiagram } from "./diagramText";

const note = (text: string, props = {}) =>
  createElement("sticky", { x: 0, y: 400, text, ...props });

describe("describeDiagram with sticky notes", () => {
  it("lists a loose note among the notes, with what it says", () => {
    const server = box(400, 0, ["API Server"]);
    const text = describeDiagram([...server.elements, note("Remember to add a cache")]);
    expect(text).toContain("1 note");
    expect(text).toMatch(/Notes:\n- "Remember to add a cache"/);
  });

  it("does not make a note the label of the box it lies on", () => {
    const server = box(400, 0, ["API Server"]);
    const onTop = note("Check the limits", { x: server.rect.x + 10, y: server.rect.y + 10 });
    const text = describeDiagram([...server.elements, onTop]);
    expect(text).toContain("API Server (rectangle)");
    expect(text).not.toContain("API Server / Check the limits");
    expect(text).toContain('"Check the limits"');
  });

  it("does not make a note the label of an arrow it is close to", () => {
    const client = box(0, 0, ["Client"]);
    const server = box(400, 0, ["API Server"]);
    const link = arrow(client.rect, server.rect);
    const near = note("Slow link", { x: 250, y: link.y - 20 });
    const text = describeDiagram([...client.elements, ...server.elements, link, near]);
    expect(text).toContain("Client -> API Server");
    expect(text).not.toContain('Client -> API Server: "Slow link"');
    expect(text).toContain('"Slow link"');
  });

  it("makes a note an arrow sticks to a part of the diagram", () => {
    const client = box(0, 0, ["Client"]);
    const queue = note("Message queue", { id: "queue", x: 400, y: 0, height: 100 });
    const link = arrow(client.rect, queue);
    const text = describeDiagram([...client.elements, queue, link] as SceneElement[]);
    expect(text).toContain("Message queue (sticky note)");
    expect(text).toContain("Client -> Message queue");
    expect(text).not.toContain("Notes:");
  });

  it("ignores a note with no words, and a deleted one", () => {
    const text = describeDiagram([note(""), note("gone", { isDeleted: true })]);
    expect(text).not.toContain("Notes:");
  });
});

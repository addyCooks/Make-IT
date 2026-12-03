import { describe, expect, it } from "vitest";
import { HOSTED_TOOLS } from "@/mcp/hosted/tools";
import { PASTEL_NAMES } from "@/lib/style/palette";
import { CONNECTOR } from "./connectorContent";

describe("the connector section of the landing page", () => {
  it("has an anchor, a coloured tag, a title and a lead that says nothing needs installing", () => {
    expect(CONNECTOR.id).toBe("connector");
    expect(PASTEL_NAMES).toContain(CONNECTOR.tagColor);
    expect(CONNECTOR.tag.length).toBeGreaterThan(3);
    expect(CONNECTOR.title.length).toBeGreaterThan(10);
    expect(CONNECTOR.lead.length).toBeGreaterThan(60);
    expect(CONNECTOR.lead).toMatch(/nothing to install/i);
  });

  it("points at the address the website really serves the connector on", () => {
    expect(CONNECTOR.path).toBe("/mcp");
  });

  it("explains how to start in three steps: add the address, sign in and allow, then ask", () => {
    expect(CONNECTOR.steps).toHaveLength(3);
    for (const step of CONNECTOR.steps) {
      expect(step.title.length).toBeGreaterThan(5);
      expect(step.text.length).toBeGreaterThan(30);
    }
    expect(CONNECTOR.steps[1].title).toMatch(/allow/i);
  });

  it("lists exactly the tools the connector really has, in the same order", () => {
    expect(CONNECTOR.tools.map((tool) => tool.name)).toEqual(HOSTED_TOOLS.map((tool) => tool.name));
    expect(CONNECTOR.tools).toHaveLength(10);
    for (const tool of CONNECTOR.tools) expect(tool.label.length).toBeGreaterThan(4);
  });

  it("says what the connector can never do, and that a local server exists for files", () => {
    expect(CONNECTOR.limits).toMatch(/delete/i);
    expect(CONNECTOR.limits).toMatch(/invite/i);
    expect(CONNECTOR.local).toMatch(/\.makeit/);
  });
});

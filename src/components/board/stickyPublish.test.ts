import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { PASTEL_COLORS } from "@/lib/style/palette";
import { summarize } from "./publish";

describe("what the canvas publishes about a sticky note", () => {
  it("is its kind, its words, its colour, its font and its tilt", () => {
    const paper = createElement("sticky", {
      x: 10,
      y: 20,
      text: "Buy milk",
      backgroundColor: PASTEL_COLORS.pink,
      angle: 0.03,
    });
    const [summary] = summarize([paper], [paper.id]);
    expect(summary).toMatchObject({
      type: "sticky",
      text: "Buy milk",
      angle: 0.03,
      selected: true,
      style: { backgroundColor: PASTEL_COLORS.pink, fontFamily: "hand" },
    });
  });
});

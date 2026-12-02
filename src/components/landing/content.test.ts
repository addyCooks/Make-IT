import { describe, expect, it } from "vitest";
import { PASTEL_NAMES } from "@/lib/style/palette";
import { ALSO, DECORATIONS, FEATURES, NAV_LINKS } from "./content";

describe("the landing page's content", () => {
  describe("the three standout features", () => {
    it("are the interview, the code and the branches, in that order", () => {
      expect(FEATURES.map((feature) => feature.picture)).toEqual(["interview", "code", "branches"]);
    });

    it("each have an anchor id, a title, a lead, at least three points and a real picture description", () => {
      for (const feature of FEATURES) {
        expect(feature.id, feature.title).toMatch(/^[a-z-]+$/);
        expect(feature.title.length).toBeGreaterThan(10);
        expect(feature.lead.length).toBeGreaterThan(60);
        expect(feature.points.length).toBeGreaterThanOrEqual(3);
        expect(feature.alt.length).toBeGreaterThanOrEqual(20);
        expect(PASTEL_NAMES).toContain(feature.tagColor);
      }
      expect(new Set(FEATURES.map((feature) => feature.id)).size).toBe(FEATURES.length);
    });

    it("name three different pastel colours for their tags", () => {
      expect(new Set(FEATURES.map((feature) => feature.tagColor)).size).toBe(3);
    });
  });

  describe("the links in the top bar", () => {
    it("jump to the three features, and every one of them exists on the page", () => {
      expect(NAV_LINKS.map((link) => link.href)).toEqual(
        FEATURES.map((feature) => `#${feature.id}`),
      );
      for (const link of NAV_LINKS) expect(link.label.length).toBeGreaterThan(3);
    });
  });

  describe("the smaller features", () => {
    it("are six cards, each on a different pastel colour", () => {
      expect(ALSO).toHaveLength(6);
      expect(ALSO.map((card) => card.color)).toEqual([...PASTEL_NAMES]);
      for (const card of ALSO) {
        expect(card.title.length).toBeGreaterThan(3);
        expect(card.text.length).toBeGreaterThan(30);
      }
    });
  });

  describe("the floating shapes and notes around the headline", () => {
    it("are at least six, each in a pastel colour", () => {
      expect(DECORATIONS.length).toBeGreaterThanOrEqual(6);
      for (const item of DECORATIONS) expect(PASTEL_NAMES).toContain(item.color);
    });

    it("use more than four different colours, so the page feels colourful", () => {
      expect(new Set(DECORATIONS.map((item) => item.color)).size).toBeGreaterThanOrEqual(5);
    });

    it("stay to the left or right of the headline, never on top of it", () => {
      for (const item of DECORATIONS) {
        expect(["left", "right"]).toContain(item.side);
        expect(item.offset, item.kind).toBeGreaterThanOrEqual(0);
        expect(item.offset, item.kind).toBeLessThanOrEqual(16);
        expect(item.top, item.kind).toBeGreaterThanOrEqual(0);
        expect(item.top, item.kind).toBeLessThanOrEqual(85);
      }
    });

    it("are tilted a little, like things dropped on a desk", () => {
      for (const item of DECORATIONS) expect(Math.abs(item.rotate)).toBeLessThanOrEqual(20);
    });

    it("show only a few of them on a phone, where there is little room", () => {
      const onPhone = DECORATIONS.filter((item) => item.phone).length;
      expect(onPhone).toBeGreaterThanOrEqual(1);
      expect(onPhone).toBeLessThanOrEqual(3);
    });

    it("write a short label on every sticky note", () => {
      const notes = DECORATIONS.filter((item) => item.kind === "note");
      expect(notes.length).toBeGreaterThanOrEqual(2);
      for (const note of notes) expect(note.text?.length ?? 0).toBeGreaterThan(2);
    });
  });
});

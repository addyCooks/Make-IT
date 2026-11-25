import { describe, expect, it } from "vitest";
import { createElement } from "@/lib/elements/create";
import { roughOptionsFor } from "./roughOptions";

const make = (props = {}) =>
  createElement("rectangle", { x: 0, y: 0, width: 10, height: 10, ...props });

describe("roughOptionsFor", () => {
  it("passes the seed, roughness, colour and width on to rough.js", () => {
    const options = roughOptionsFor(
      make({ seed: 1234, roughness: 2, strokeColor: "#336699", strokeWidth: 4 }),
    );
    expect(options).toMatchObject({ seed: 1234, roughness: 2, stroke: "#336699", strokeWidth: 4 });
  });

  it("does not fill a shape with a transparent background", () => {
    expect(roughOptionsFor(make()).fill).toBeUndefined();
  });

  it("fills with the background colour and the chosen fill style", () => {
    const solid = roughOptionsFor(make({ backgroundColor: "#ffcc00", fillStyle: "solid" }));
    expect(solid).toMatchObject({ fill: "#ffcc00", fillStyle: "solid" });
    const hachure = roughOptionsFor(make({ backgroundColor: "#ffcc00", fillStyle: "hachure" }));
    expect(hachure.fillStyle).toBe("hachure");
    const cross = roughOptionsFor(make({ backgroundColor: "#ffcc00", fillStyle: "cross-hatch" }));
    expect(cross.fillStyle).toBe("cross-hatch");
  });

  it("draws solid lines without a dash pattern", () => {
    expect(roughOptionsFor(make({ strokeStyle: "solid" })).strokeLineDash).toBeUndefined();
  });

  it("gives dashed and dotted lines a dash pattern, with longer dashes for dashed", () => {
    const dashed = roughOptionsFor(make({ strokeStyle: "dashed" })).strokeLineDash;
    const dotted = roughOptionsFor(make({ strokeStyle: "dotted" })).strokeLineDash;
    expect(dashed).toHaveLength(2);
    expect(dotted).toHaveLength(2);
    expect(dashed![0]).toBeGreaterThan(dotted![0]);
    for (const n of [...dashed!, ...dotted!]) expect(n).toBeGreaterThan(0);
  });

  it("spaces out the hatching more for thicker lines", () => {
    const thin = roughOptionsFor(make({ strokeWidth: 1 }));
    const thick = roughOptionsFor(make({ strokeWidth: 4 }));
    expect(thick.hachureGap!).toBeGreaterThan(thin.hachureGap!);
    expect(thick.fillWeight!).toBeGreaterThan(thin.fillWeight!);
  });

  it("draws a clean single line when roughness is 0 (architect)", () => {
    expect(roughOptionsFor(make({ roughness: 0 })).disableMultiStroke).toBe(true);
    expect(roughOptionsFor(make({ roughness: 1 })).disableMultiStroke).toBe(false);
  });

  it("leaves opacity out: it is applied when drawing, to the whole element at once", () => {
    expect(roughOptionsFor(make({ opacity: 50 }))).not.toHaveProperty("opacity");
  });
});

import type { Drawable, Options } from "roughjs/bin/core";
import type { RoughGenerator } from "roughjs/bin/generator";
import { arrowheadBarbs, arrowheadLength } from "@/lib/geometry/arrowhead";
import { diamondCorners, rectCorners } from "@/lib/geometry/box";
import { distance } from "@/lib/geometry/points";
import { cornerRadius, diamondCornerRadius, roundedPolygonPath } from "@/lib/geometry/roundedPath";
import type { Point } from "@/lib/geometry/viewport";
import { toAbsolutePoints } from "@/lib/elements/linear";
import type { LinearElement, SceneElement } from "@/lib/elements/types";
import { roughOptionsFor } from "./roughOptions";

/** The part of rough.js's generator that we use. A fake with these methods works in tests. */
export type ShapeGenerator = Pick<
  RoughGenerator,
  "rectangle" | "ellipse" | "polygon" | "linearPath" | "curve" | "path"
>;

type RoughPoint = [number, number];
const toRough = (p: Point): RoughPoint => [p.x, p.y];

/** The wing - tip - wing path of one arrowhead, or null if the arrow has no direction there. */
function arrowheadPath(from: Point, tip: Point, strokeWidth: number): RoughPoint[] | null {
  const barbs = arrowheadBarbs(from, tip, arrowheadLength(strokeWidth, distance(from, tip)));
  if (!barbs) return null;
  return [toRough(barbs[0]), toRough(tip), toRough(barbs[1])];
}

function linearDrawables(
  generator: ShapeGenerator,
  element: LinearElement,
  options: Options,
): Drawable[] {
  const points = toAbsolutePoints(element);
  if (points.length < 2) return [];

  const roughPoints = points.map(toRough);
  const line =
    points.length > 2
      ? generator.curve(roughPoints, options)
      : generator.linearPath(roughPoints, options);
  const drawables = [line];

  // the head is a separate, unfilled, undashed path, so a dashed or filled arrow still gets a clean tip
  const headOptions: Options = { ...options, fill: undefined, strokeLineDash: undefined };
  const last = points.length - 1;
  const heads: [boolean, Point, Point][] = [
    [element.endArrowhead === "arrow", points[last - 1], points[last]],
    [element.startArrowhead === "arrow", points[1], points[0]],
  ];
  for (const [wanted, from, tip] of heads) {
    const path = wanted ? arrowheadPath(from, tip, element.strokeWidth) : null;
    if (path) drawables.push(generator.linearPath(path, headOptions));
  }
  return drawables;
}

/**
 * Builds the rough.js drawing(s) for an element, in scene coordinates (the renderer sets up the
 * viewport and rotation). This is the slow step, which is why the result is cached per element
 * version. Pen strokes, text and sticky notes are not drawn by rough.js, so they give an empty list.
 */
export function createDrawables(generator: ShapeGenerator, element: SceneElement): Drawable[] {
  const options = roughOptionsFor(element);
  const box = { x: element.x, y: element.y, width: element.width, height: element.height };

  switch (element.type) {
    case "rectangle":
      return [
        element.edges === "round"
          ? generator.path(
              roundedPolygonPath(rectCorners(box), cornerRadius(box.width, box.height)),
              options,
            )
          : generator.rectangle(box.x, box.y, box.width, box.height, options),
      ];

    case "diamond": {
      const corners = diamondCorners(box);
      return [
        element.edges === "round"
          ? generator.path(
              roundedPolygonPath(corners, diamondCornerRadius(box.width, box.height)),
              options,
            )
          : generator.polygon(corners.map(toRough), options),
      ];
    }

    case "ellipse":
      return [
        generator.ellipse(
          box.x + box.width / 2,
          box.y + box.height / 2,
          box.width,
          box.height,
          options,
        ),
      ];

    case "line":
    case "arrow":
      return linearDrawables(generator, element, options);

    case "pen":
    case "text":
    case "sticky":
      return [];
  }
}

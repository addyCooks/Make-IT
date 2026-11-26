import { createElement } from "@/lib/elements/create";
import { normalizePoints } from "@/lib/elements/linear";
import type { SceneElement } from "@/lib/elements/types";
import type { Box } from "@/lib/geometry/box";
import { clamp } from "@/lib/geometry/clamp";
import type { Point } from "@/lib/geometry/viewport";
import { BACKGROUND_COLORS, STROKE_COLORS } from "@/lib/style/options";

/** A small, fast random number generator: the same seed always gives the same numbers (0 up to, not including, 1). */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How much room each shape gets on a stress board, in scene units: the density stays the same at any count. */
const SPACING = 130;

/** A square area, centred on `center`, that holds `count` shapes at the usual density. */
export function stressArea(count: number, center: Point): Box {
  const side = Math.ceil(Math.sqrt(Math.max(1, count)) * SPACING);
  return { x: center.x - side / 2, y: center.y - side / 2, width: side, height: side };
}

const WORDS = [
  "users",
  "orders",
  "payments",
  "API gateway",
  "cache",
  "postgres",
  "queue",
  "worker",
  "auth service",
  "cdn",
  "search",
  "billing",
];
const FILL_COLORS = BACKGROUND_COLORS.filter((color) => color !== "transparent");
const WIDTHS = [1, 2, 2, 2, 4];
const FILL_STYLES = ["hachure", "hachure", "cross-hatch", "solid"] as const;

export interface StressOptions {
  /** The same seed gives the same shapes. */
  seed: number;
  /** Where the shapes go. */
  area: Box;
  /** Each id is this plus a number. Use a different prefix each time shapes are added to one board. */
  idPrefix?: string;
}

/**
 * Random shapes for testing how the board copes with a lot of them: rectangles, ellipses, diamonds,
 * arrows, short texts and freehand strokes, a third of the closed shapes filled (hachure fills are the
 * slowest thing to draw). Everything is plain data, valid like a saved board, and stays inside `area`.
 * The text boxes are sized by a rough guess, not by measuring a font.
 */
export function generateStressShapes(count: number, options: StressOptions): SceneElement[] {
  const random = createRandom(options.seed);
  const { area } = options;
  const prefix = options.idPrefix ?? "stress-";
  const between = (min: number, max: number) => min + random() * (max - min);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
  /** A point in the area, at least `margin` from its edges (or in the middle if the area is smaller than that). */
  const place = (margin: number): Point => ({
    x:
      area.width > 2 * margin
        ? between(area.x + margin, area.x + area.width - margin)
        : area.x + area.width / 2,
    y:
      area.height > 2 * margin
        ? between(area.y + margin, area.y + area.height - margin)
        : area.y + area.height / 2,
  });
  const inside = (p: Point): Point => ({
    x: clamp(p.x, area.x, area.x + area.width),
    y: clamp(p.y, area.y, area.y + area.height),
  });

  const shapes: SceneElement[] = [];
  for (let i = 0; i < count; i++) {
    const kind = random();
    const common = {
      id: `${prefix}${i}`,
      seed: Math.floor(random() * 2 ** 31),
      strokeColor: pick(STROKE_COLORS),
      strokeWidth: pick(WIDTHS),
    };

    if (kind < 0.6) {
      // a closed shape: rectangle (34%), ellipse (18%) or diamond (8%)
      const type = kind < 0.34 ? "rectangle" : kind < 0.52 ? "ellipse" : "diamond";
      const width = between(40, 180);
      const height = between(30, 120);
      const corner = place(0);
      const x = clamp(corner.x - width / 2, area.x, area.x + Math.max(0, area.width - width));
      const y = clamp(corner.y - height / 2, area.y, area.y + Math.max(0, area.height - height));
      const filled = random() < 0.3;
      shapes.push(
        createElement(type, {
          ...common,
          x,
          y,
          width,
          height,
          ...(filled ? { backgroundColor: pick(FILL_COLORS), fillStyle: pick(FILL_STYLES) } : {}),
        }),
      );
    } else if (kind < 0.74) {
      const start = place(0);
      const angle = between(0, Math.PI * 2);
      const length = between(60, 200);
      const end = inside({
        x: start.x + Math.cos(angle) * length,
        y: start.y + Math.sin(angle) * length,
      });
      shapes.push(createElement("arrow", { ...common, ...normalizePoints([start, end]) }));
    } else if (kind < 0.86) {
      const text = pick(WORDS);
      const width = text.length * 11;
      const height = 25;
      const corner = place(0);
      shapes.push(
        createElement("text", {
          ...common,
          text,
          x: clamp(corner.x, area.x, area.x + Math.max(0, area.width - width)),
          y: clamp(corner.y, area.y, area.y + Math.max(0, area.height - height)),
          width,
          height,
        }),
      );
    } else {
      // a freehand stroke: a wobbly walk of 8 to 25 points
      let point = place(0);
      const points: Point[] = [point];
      const steps = 8 + Math.floor(random() * 18);
      let heading = between(0, Math.PI * 2);
      for (let s = 1; s < steps; s++) {
        heading += between(-0.6, 0.6);
        const step = between(6, 14);
        point = inside({
          x: point.x + Math.cos(heading) * step,
          y: point.y + Math.sin(heading) * step,
        });
        points.push(point);
      }
      shapes.push(createElement("pen", { ...common, ...normalizePoints(points) }));
    }
  }
  return shapes;
}

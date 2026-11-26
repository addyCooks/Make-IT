import { getElementBounds } from "@/lib/elements/bounds";
import type { SceneElement } from "@/lib/elements/types";
import { rectCorners, type Box } from "@/lib/geometry/box";
import { rotatePoint } from "@/lib/geometry/points";
import { sceneToScreen, type Point, type Viewport } from "@/lib/geometry/viewport";
import { outermostGroupId } from "@/lib/scene/groups";
import {
  getHandles,
  getSelectionFrame,
  handleKindsFor,
  handleLayout,
  paddedBox,
  type HandleName,
} from "@/lib/scene/handles";
import type { DrawingContext } from "./renderBoard";

/** What to draw for the selection, all in screen pixels. */
export interface OverlayModel {
  /** The frame around everything selected (four corners, clockwise). Dashed for a group. */
  frame: { corners: Point[]; dashed: boolean } | null;
  /** A faint outline for each element when several separate elements are selected. */
  outlines: Point[][];
  handles: { name: HandleName; position: Point }[];
  /** The box being dragged on empty canvas. */
  marquee: Box | null;
}

export interface OverlayParams {
  viewport: Viewport;
  /** The selected elements (live ones only). */
  selected: readonly SceneElement[];
  /** The selection box being dragged, in scene coordinates. */
  marquee: Box | null;
}

/** Works out where the frame, the handles and the selection box go on screen. */
export function buildOverlay({ viewport, selected, marquee }: OverlayParams): OverlayModel {
  const toScreen = (point: Point) => sceneToScreen(viewport, point);

  let screenMarquee: Box | null = null;
  if (marquee) {
    const origin = toScreen(marquee);
    screenMarquee = {
      x: origin.x,
      y: origin.y,
      width: marquee.width * viewport.zoom,
      height: marquee.height * viewport.zoom,
    };
  }

  const frame = getSelectionFrame(selected);
  if (!frame) return { frame: null, outlines: [], handles: [], marquee: screenMarquee };

  const layout = handleLayout(viewport.zoom, handleKindsFor(selected));
  const center = { x: frame.box.x + frame.box.width / 2, y: frame.box.y + frame.box.height / 2 };
  const corners = rectCorners(paddedBox(frame.box, layout.pad)).map((corner) =>
    toScreen(rotatePoint(corner, center, frame.angle)),
  );
  const handles = getHandles(frame, layout).map((handle) => ({
    name: handle.name,
    position: toScreen(handle.position),
  }));

  // A group is shown as one dashed frame; separate elements also get a faint outline each.
  const firstGroup = outermostGroupId(selected[0]);
  const isGroup =
    selected.length > 1 &&
    firstGroup !== null &&
    selected.every((el) => outermostGroupId(el) === firstGroup);
  const outlines =
    selected.length > 1 && !isGroup
      ? selected.map((element) => {
          const own = getElementBounds({ ...element, angle: 0 });
          const middle = { x: own.x + own.width / 2, y: own.y + own.height / 2 };
          return rectCorners(own).map((corner) =>
            toScreen(rotatePoint(corner, middle, element.angle)),
          );
        })
      : [];

  return { frame: { corners, dashed: isGroup }, outlines, handles, marquee: screenMarquee };
}

const ACCENT = "#6366f1";
const ACCENT_FAINT = "rgba(99, 102, 241, 0.55)";
const MARQUEE_FILL = "rgba(99, 102, 241, 0.08)";
const HANDLE_SIZE = 8;
const ROTATE_RADIUS = 5;

function tracePolygon(ctx: DrawingContext, points: readonly Point[]): void {
  ctx.beginPath();
  points.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.closePath();
}

/** Paints an overlay model. The context must be set up for screen (CSS) pixels. */
export function drawOverlay(ctx: DrawingContext, model: OverlayModel): void {
  ctx.save();

  if (model.marquee) {
    const { x, y, width, height } = model.marquee;
    tracePolygon(ctx, [
      { x, y },
      { x: x + width, y },
      { x: x + width, y: y + height },
      { x, y: y + height },
    ]);
    ctx.fillStyle = MARQUEE_FILL;
    ctx.fill();
    ctx.strokeStyle = ACCENT_FAINT;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  for (const outline of model.outlines) {
    tracePolygon(ctx, outline);
    ctx.strokeStyle = ACCENT_FAINT;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  if (model.frame) {
    tracePolygon(ctx, model.frame.corners);
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 1.5;
    if (model.frame.dashed) ctx.setLineDash([6, 4]);
    ctx.stroke();
    if (model.frame.dashed) ctx.setLineDash([]);
  }

  for (const handle of model.handles) {
    const { x, y } = handle.position;
    ctx.beginPath();
    if (handle.name === "rotate") {
      ctx.arc(x, y, ROTATE_RADIUS, 0, Math.PI * 2);
    } else {
      const half = HANDLE_SIZE / 2;
      ctx.moveTo(x - half, y - half);
      ctx.lineTo(x + half, y - half);
      ctx.lineTo(x + half, y + half);
      ctx.lineTo(x - half, y + half);
      ctx.closePath();
    }
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  ctx.restore();
}

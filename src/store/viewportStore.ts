import { create } from "zustand";
import { panBy, defaultViewport, type Point, type Viewport } from "@/lib/geometry/viewport";
import { clampZoom, resetZoomAt, zoomByAt } from "@/lib/geometry/zoom";

interface ViewportState {
  /** Which part of the infinite scene is on screen. Local to this browser tab, not part of the scene. */
  viewport: Viewport;
  /** Whether the dotted grid background is drawn. */
  gridEnabled: boolean;
}

interface ViewportActions {
  /** Moves the content by (dx, dy) screen pixels. */
  panBy: (dx: number, dy: number) => void;
  /** Multiplies the zoom by `factor`, keeping the scene point under `screenPoint` where it is. */
  zoomBy: (factor: number, screenPoint: Point) => void;
  /** Back to 100%, keeping the scene point under `screenPoint` where it is. */
  resetZoom: (screenPoint: Point) => void;
  toggleGrid: () => void;
  /** Sets the whole view (a saved one, or the result of "zoom to fit"). The zoom is kept within its limits. */
  setViewport: (viewport: Viewport) => void;
  setGridEnabled: (enabled: boolean) => void;
}

export const initialViewportState: ViewportState = {
  viewport: defaultViewport,
  gridEnabled: true,
};

/**
 * The camera: where we are looking at the scene and how far we are zoomed in.
 * All the maths lives in src/lib/geometry; this store only holds the result.
 */
export const useViewportStore = create<ViewportState & ViewportActions>((set) => ({
  ...initialViewportState,
  panBy: (dx, dy) => set((s) => ({ viewport: panBy(s.viewport, dx, dy) })),
  zoomBy: (factor, screenPoint) =>
    set((s) => ({ viewport: zoomByAt(s.viewport, screenPoint, factor) })),
  resetZoom: (screenPoint) => set((s) => ({ viewport: resetZoomAt(s.viewport, screenPoint) })),
  toggleGrid: () => set((s) => ({ gridEnabled: !s.gridEnabled })),
  setViewport: (viewport) => set({ viewport: { ...viewport, zoom: clampZoom(viewport.zoom) } }),
  setGridEnabled: (gridEnabled) => set({ gridEnabled }),
}));

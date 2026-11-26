"use client";

import { useEffect, useState } from "react";
import { createFpsMeter } from "@/lib/perf/stats";

export interface FrameStats {
  /** Frames per second over the last second. */
  fps: number;
  /** How many shapes the last frame drew (the ones that were on screen). */
  drawn: number;
  /** How many shapes the board has. */
  shapes: number;
}

/** How often the numbers on the panel are refreshed, in milliseconds. Faster would only make them hard to read. */
const REFRESH_MS = 500;

/**
 * For the dev panel: counts the frames the browser really shows and, twice a second, reads how
 * many shapes there are and how many of them the canvas drew (both are published on the canvas).
 */
export function useFrameStats(): FrameStats {
  const [stats, setStats] = useState<FrameStats>({ fps: 0, drawn: 0, shapes: 0 });

  useEffect(() => {
    const meter = createFpsMeter(1000);
    let frame = 0;
    const onFrame = (now: number) => {
      meter.tick(now);
      frame = requestAnimationFrame(onFrame);
    };
    frame = requestAnimationFrame(onFrame);

    const timer = window.setInterval(() => {
      const canvas = document.querySelector<HTMLElement>('[data-testid="board-canvas"]');
      setStats({
        fps: Math.round(meter.fps(performance.now())),
        drawn: Number(canvas?.dataset.drawn ?? 0),
        shapes: Number(canvas?.dataset.elementCount ?? 0),
      });
    }, REFRESH_MS);

    return () => {
      cancelAnimationFrame(frame);
      window.clearInterval(timer);
    };
  }, []);

  return stats;
}

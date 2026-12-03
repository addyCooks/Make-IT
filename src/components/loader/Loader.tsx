"use client";

import { useEffect, useRef, useState } from "react";
import type { AnimationItem } from "lottie-web/build/player/lottie_light";
import {
  LOADER_PATH,
  LOADER_VIEW_BOX,
  loaderHeight,
  loaderPixels,
  shouldAnimate,
  stillFrame,
  type LoaderSize,
} from "@/lib/style/loader";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

/**
 * The website's loading animation (public/loader.json), used in place of the words "Loading…".
 *
 * The animation is a picture, so `label` says in words what is loading, for a screen reader (it is only drawn on the
 * screen when `showLabel` is on). The player (lottie-web, the light build) is only fetched when a loader is shown.
 * For somebody who asked for less motion the animation stands still on one frame.
 */
export function Loader({
  label,
  size = "md",
  showLabel = false,
  className = "",
}: {
  label: string;
  size?: LoaderSize;
  showLabel?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState(false);
  const animating = shouldAnimate(usePrefersReducedMotion());

  useEffect(() => {
    const container = box.current;
    if (!container) return;
    let cancelled = false;
    let animation: AnimationItem | undefined;
    import("lottie-web/build/player/lottie_light")
      .then(({ default: lottie }) => {
        if (cancelled) return;
        const item = lottie.loadAnimation({
          container,
          renderer: "svg",
          path: LOADER_PATH,
          loop: animating,
          autoplay: animating,
          rendererSettings: { viewBoxSize: LOADER_VIEW_BOX },
        });
        animation = item;
        item.addEventListener("DOMLoaded", () => {
          if (!animating) item.goToAndStop(stillFrame(item.totalFrames), true);
          if (!cancelled) setDrawn(true);
        });
      })
      .catch(() => undefined); // no picture (offline, say): the pulsing dot and the label are still there
    return () => {
      cancelled = true;
      animation?.destroy();
      setDrawn(false);
    };
  }, [animating]);

  return (
    <div
      role="status"
      data-testid="loader"
      data-animating={String(animating)}
      className={`inline-flex flex-col items-center gap-2 ${className}`}
    >
      <div
        className="relative max-w-full"
        style={{ width: loaderPixels(size), height: loaderHeight(size) }}
      >
        {!drawn && (
          <span
            aria-hidden="true"
            className="absolute inset-0 m-auto size-5 animate-pulse rounded-full bg-indigo-200 dark:bg-indigo-800"
          />
        )}
        <div ref={box} aria-hidden="true" className="absolute inset-0" />
      </div>
      <span className={showLabel ? "text-sm text-zinc-600 dark:text-zinc-300" : "sr-only"}>
        {label}
      </span>
    </div>
  );
}

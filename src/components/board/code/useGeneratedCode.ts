"use client";

import { useEffect, useMemo, useState } from "react";
import { generateCode, type CodeMode, type CodeResult } from "@/lib/codegen/generate";
import { useSceneStore } from "@/store/sceneStore";

/** How long the drawing must stay unchanged before the code is worked out again, in milliseconds. */
const QUIET_MS = 200;

/**
 * The code for the drawing on the board, kept up to date as you draw. It waits a moment after the last change
 * (so dragging a shape does not redo the work on every mouse move) and works out the code again only then.
 */
export function useGeneratedCode(mode: CodeMode): CodeResult {
  const elements = useSceneStore((state) => state.elements);
  const [settled, setSettled] = useState(elements);

  useEffect(() => {
    const timer = setTimeout(() => setSettled(elements), QUIET_MS);
    return () => clearTimeout(timer);
  }, [elements]);

  return useMemo(() => generateCode(settled, mode), [settled, mode]);
}

import type { CSSProperties } from "react";
import { PASTEL_COLORS, type PastelName } from "@/lib/style/palette";

/** A coloured shape that floats beside the words, like the ones on the landing page. Decoration only. */
export function FloatingShape({
  color,
  className,
  style,
}: {
  color: PastelName;
  className: string;
  style?: CSSProperties;
}) {
  return (
    <span
      aria-hidden="true"
      className={`motion-float pointer-events-none absolute hidden shadow-md sm:block ${className}`}
      style={{ backgroundColor: PASTEL_COLORS[color], ...style }}
    />
  );
}

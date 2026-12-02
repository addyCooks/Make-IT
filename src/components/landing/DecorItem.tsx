import type { CSSProperties } from "react";
import { NOTE_INK, PASTEL_COLORS } from "@/lib/style/palette";
import type { Decoration } from "./content";

/** The four small squares at the corners of a selected shape, like the handles on the board. */
function Handles() {
  const corner = "absolute size-2.5 rounded-[2px] border-2 border-indigo-500 bg-white";
  return (
    <>
      <span className={`${corner} -top-1.5 -left-1.5`} />
      <span className={`${corner} -top-1.5 -right-1.5`} />
      <span className={`${corner} -bottom-1.5 -left-1.5`} />
      <span className={`${corner} -right-1.5 -bottom-1.5`} />
    </>
  );
}

/** What one decoration looks like. `data-fill` marks the part that carries its pastel colour. */
function Shape({ item }: { item: Decoration }) {
  const fill = PASTEL_COLORS[item.color];
  switch (item.kind) {
    case "square":
      return (
        <div
          data-fill
          className="rounded-2xl shadow-md"
          style={{ width: item.size, height: item.size, backgroundColor: fill }}
        />
      );
    case "circle":
      return (
        <div className="relative rounded-full ring-2 ring-indigo-500" style={{ padding: 0 }}>
          <div
            data-fill
            className="rounded-full shadow-md"
            style={{ width: item.size, height: item.size, backgroundColor: fill }}
          />
          {item.selected && <Handles />}
        </div>
      );
    case "diamond":
      return (
        <div
          data-fill
          className="rotate-45 rounded-xl shadow-md"
          style={{ width: item.size, height: item.size, backgroundColor: fill }}
        />
      );
    case "note":
      return (
        <div
          data-fill
          className="flex items-center justify-center rounded-md p-4 text-center text-lg leading-snug shadow-md"
          style={{
            width: item.size,
            height: item.size * 0.8,
            backgroundColor: fill,
            color: NOTE_INK,
            fontFamily: "Kalam, cursive",
          }}
        >
          {item.text}
        </div>
      );
    case "tag":
      return (
        <div
          data-fill
          className="rounded-full border border-black/5 px-4 py-1.5 text-center text-sm font-medium shadow-sm"
          style={{ minWidth: item.size, backgroundColor: fill, color: NOTE_INK }}
        >
          {item.text}
        </div>
      );
    case "squiggle":
      return (
        <svg width={item.size} height={item.size * 0.5} viewBox="0 0 92 46" fill="none">
          <path
            d="M4 38 C 18 4, 30 4, 40 24 S 62 44, 70 22 S 82 8, 88 6"
            stroke="#4f46e5"
            strokeWidth="4"
            strokeLinecap="round"
            opacity="0.75"
          />
        </svg>
      );
  }
}

/**
 * One floating shape or note. It is decoration only: hidden from screen readers and from the mouse. Placed with
 * `floating`, it sits at its spot in the top section; without it, it just takes its place in a row.
 */
export function DecorItem({
  item,
  floating,
  index,
}: {
  item: Decoration;
  floating: boolean;
  /** Where it is in the list: each one pops in a little after the one before, and bobs at its own pace. */
  index: number;
}) {
  const style = (
    floating
      ? {
          [item.side]: `${item.offset}%`,
          top: `${item.top}%`,
          rotate: `${item.rotate}deg`,
          // a negative delay starts each one part-way through its bob, so they never move in step
          "--motion-float-time": `${6 + (index % 4) * 1.4}s`,
          "--motion-delay": `-${(index * 1.7).toFixed(1)}s`,
        }
      : { rotate: `${item.rotate}deg`, scale: "0.6" }
  ) as CSSProperties;
  return (
    <div
      data-testid="hero-decor"
      aria-hidden="true"
      className={`pointer-events-none ${floating ? "motion-float absolute" : ""}`}
      style={style}
    >
      {/* the pop-in is on its own layer, so that it does not fight the bobbing of the layer outside */}
      <div className="motion-pop" style={{ animationDelay: `${250 + index * 90}ms` }}>
        <Shape item={item} />
      </div>
    </div>
  );
}

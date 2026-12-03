import type { CSSProperties } from "react";
import { delayed } from "@/components/landing/motion";
import { primaryPill } from "@/components/landing/styles";
import { PASTEL_COLORS, type PastelName } from "@/lib/style/palette";

const gridClass = "grid gap-5 sm:grid-cols-2 lg:grid-cols-3";

/** While the boards load: three pale cards that pulse, so the page does not jump when the real ones arrive. */
export function BoardsSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading your boards…</span>
      <ul aria-hidden="true" className={gridClass}>
        {[0, 1, 2].map((slot) => (
          <li
            key={slot}
            className="animate-pulse rounded-3xl border border-zinc-200 bg-white p-3 shadow-md dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="aspect-[16/10] rounded-2xl bg-zinc-100 dark:bg-zinc-800" />
            <div className="mt-4 h-4 w-2/3 rounded-full bg-zinc-200 dark:bg-zinc-700" />
            <div className="mt-3 h-3 w-1/3 rounded-full bg-zinc-100 dark:bg-zinc-800" />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A coloured shape that floats beside the words, like the ones on the landing page. Decoration only. */
function Shape({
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

/** The page of somebody with no boards yet: a friendly card with one big button. */
export function NoBoards({ creating, onCreate }: { creating: boolean; onCreate: () => void }) {
  return (
    <div
      data-testid="no-boards"
      className="motion-rise relative overflow-hidden rounded-3xl border border-dashed border-zinc-300 bg-white/70 px-6 py-16 text-center shadow-sm dark:border-zinc-700 dark:bg-zinc-900/60"
    >
      <Shape color="pink" className="top-8 left-[9%] size-14 rotate-12 rounded-2xl" />
      <Shape
        color="blue"
        className="right-[10%] bottom-8 size-12 rounded-full"
        style={delayed(-2000)}
      />
      <Shape
        color="yellow"
        className="top-10 right-[16%] h-12 w-16 -rotate-6 rounded-md"
        style={delayed(-4000)}
      />
      <div className="relative mx-auto flex max-w-xl flex-col items-center gap-3">
        <h2 className="text-2xl font-bold tracking-tight text-balance sm:text-3xl">
          Your first board is one click away
        </h2>
        <p className="text-zinc-600 dark:text-zinc-300">
          Sketch a system, plan a database or practise an interview. Every board you make is saved
          here. You can also open a link somebody sent you.
        </p>
        <button
          type="button"
          data-testid="new-board-empty"
          disabled={creating}
          onClick={onCreate}
          className={`${primaryPill} mt-3 disabled:opacity-60`}
        >
          {creating ? "Creating…" : "Make your first board"}
        </button>
      </div>
    </div>
  );
}

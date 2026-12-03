import { delayed } from "@/components/landing/motion";
import { primaryPill } from "@/components/landing/styles";
import { Loader } from "@/components/loader/Loader";
import { FloatingShape as Shape } from "./FloatingShape";

/** While the boards load: the website's loading animation, in the place the boards will take. */
export function BoardsLoading() {
  return (
    <div className="flex justify-center py-16">
      <Loader label="Loading your boards…" />
    </div>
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

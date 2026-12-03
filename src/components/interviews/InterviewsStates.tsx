import { delayed } from "@/components/landing/motion";
import { primaryPill } from "@/components/landing/styles";
import { Loader } from "@/components/loader/Loader";
import { FloatingShape as Shape } from "../boards/FloatingShape";

/** While the list loads: the website's loading animation, in the place the interviews will take. */
export function InterviewsLoading() {
  return (
    <div className="flex justify-center py-16">
      <Loader label="Loading your interviews…" />
    </div>
  );
}

/** While one interview is being opened. */
export function InterviewOpening() {
  return (
    <div className="flex justify-center rounded-3xl border border-dashed border-zinc-300 bg-white/70 py-16 dark:border-zinc-700 dark:bg-zinc-900/60">
      <Loader label="Opening the interview…" />
    </div>
  );
}

/** What stands where the chosen interview will open, before one is chosen. */
export function PickAnInterview() {
  return (
    <p
      data-testid="saved-interview-pick"
      className="rounded-3xl border border-dashed border-zinc-300 bg-white/70 px-6 py-12 text-center text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-300"
    >
      Pick an interview to see its score, chat and board.
    </p>
  );
}

/** The page of somebody with no saved interviews yet: a friendly card with one big button. */
export function NoInterviews() {
  return (
    <div
      data-testid="saved-interviews-empty"
      className="motion-rise relative overflow-hidden rounded-3xl border border-dashed border-zinc-300 bg-white/70 px-6 py-16 text-center shadow-sm dark:border-zinc-700 dark:bg-zinc-900/60"
    >
      <Shape color="green" className="top-8 left-[9%] size-14 rotate-12 rounded-2xl" />
      <Shape
        color="purple"
        className="right-[10%] bottom-8 size-12 rounded-full"
        style={delayed(-2000)}
      />
      <Shape
        color="orange"
        className="top-10 right-[16%] h-12 w-16 -rotate-6 rounded-md"
        style={delayed(-4000)}
      />
      <div className="relative mx-auto flex max-w-xl flex-col items-center gap-3">
        <h2 className="text-2xl font-bold tracking-tight text-balance sm:text-3xl">
          Your first practice interview is waiting
        </h2>
        <p className="text-zinc-600 dark:text-zinc-300">
          No saved interviews yet. Start one with the chat button on the board; when you finish it,
          it is saved here with its score, the chat and your drawing.
        </p>
        <a href="/board" data-testid="start-interview-link" className={`${primaryPill} mt-3`}>
          Start a practice interview
        </a>
      </div>
    </div>
  );
}

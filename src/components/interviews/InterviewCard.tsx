import { delayed, liftOnHover } from "@/components/landing/motion";
import { staggerDelay } from "@/lib/boards/dashboardLook";
import { scoreTint } from "@/lib/interviews/interviewsLook";
import type { SavedInterviewSummary } from "@/lib/interviews/api";
import { NOTE_INK, PASTEL_COLORS } from "@/lib/style/palette";

/** One line of the list of saved interviews: a white card with the topic, the date and length, and a pastel score. */
export function InterviewCard({
  interview,
  index,
  selected,
  onOpen,
}: {
  interview: SavedInterviewSummary;
  index: number;
  selected: boolean;
  onOpen: () => void;
}) {
  return (
    <li style={delayed(staggerDelay(index))} className="motion-rise">
      <button
        type="button"
        data-testid="saved-interview"
        aria-current={selected}
        onClick={onOpen}
        className={`${liftOnHover} w-full rounded-2xl border bg-white p-4 text-left shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:bg-zinc-900 ${
          selected
            ? "border-indigo-400 ring-2 ring-indigo-200 dark:border-indigo-500 dark:ring-indigo-900"
            : "border-zinc-200 dark:border-zinc-800"
        }`}
      >
        <span className="flex items-start justify-between gap-3">
          <span className="block font-semibold">{interview.topic}</span>
          <span
            data-testid="interview-score-tag"
            className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold"
            style={{
              backgroundColor: PASTEL_COLORS[scoreTint(interview.overall)],
              color: NOTE_INK,
            }}
          >
            {interview.overall} / 10
          </span>
        </span>
        <span className="mt-1 block text-xs text-zinc-600 dark:text-zinc-300">
          {new Date(interview.startedAt).toLocaleDateString()} · {interview.minutes} min
        </span>
      </button>
    </li>
  );
}

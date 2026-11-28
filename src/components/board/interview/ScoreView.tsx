"use client";

import { CRITERIA, CRITERION_LABELS, type InterviewScore } from "@/lib/ai/score";

/** The result of an interview: four scores out of 10, the overall score, and what to keep and what to improve. */
export function ScoreView({ score }: { score: InterviewScore }) {
  return (
    <div data-testid="interview-score" className="flex flex-col gap-3 text-sm">
      <div className="flex items-baseline justify-between rounded-lg bg-indigo-50 px-3 py-2 dark:bg-indigo-950">
        <span className="font-medium">Overall</span>
        <span data-testid="interview-overall" className="text-xl font-semibold">
          {score.overall} <span className="text-sm font-normal opacity-70">/ 10</span>
        </span>
      </div>

      <ul className="flex flex-col gap-1.5">
        {CRITERIA.map((criterion) => {
          const value = score.scores[criterion];
          return (
            <li
              key={criterion}
              data-testid="interview-criterion"
              data-criterion={criterion}
              data-score={value}
              className="flex items-center gap-2"
            >
              <span className="w-28 shrink-0">{CRITERION_LABELS[criterion]}</span>
              <span
                role="img"
                aria-label={`${value} out of 10`}
                className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700"
              >
                <span
                  className="block h-full rounded-full bg-indigo-500"
                  style={{ width: `${value * 10}%` }}
                />
              </span>
              <span className="w-8 text-right tabular-nums">{value}/10</span>
            </li>
          );
        })}
      </ul>

      {score.summary && <p className="text-zinc-700 dark:text-zinc-300">{score.summary}</p>}

      <section aria-label="Done well">
        <h3 className="mb-1 font-semibold text-green-700 dark:text-green-400">Done well</h3>
        <ul className="list-disc pl-5">
          {score.strengths.map((item, index) => (
            <li key={index} data-testid="interview-strength">
              {item}
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="To improve">
        <h3 className="mb-1 font-semibold text-amber-700 dark:text-amber-400">To improve</h3>
        <ul className="list-disc pl-5">
          {score.improvements.map((item, index) => (
            <li key={index} data-testid="interview-improvement">
              {item}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

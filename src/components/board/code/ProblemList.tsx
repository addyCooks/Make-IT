"use client";

import type { Problem } from "@/lib/codegen/diagram";
import { selectAndShow } from "./codeActions";

/**
 * What is wrong with the drawing, or worth knowing, in plain words. Clicking a message selects the shapes it
 * is about (and shows them if they are off screen). Errors are red, warnings yellow.
 */
export function ProblemList({ problems }: { problems: readonly Problem[] }) {
  if (problems.length === 0) return null;
  return (
    <ul data-testid="code-problems" className="flex flex-col gap-1.5">
      {problems.map((problem, index) => {
        const error = problem.level === "error";
        return (
          <li key={index}>
            <button
              type="button"
              data-testid="code-problem"
              data-level={problem.level}
              onClick={() => selectAndShow(problem.elementIds)}
              title="Select what this is about"
              className={`flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-indigo-500 ${
                error
                  ? "border-red-300 bg-red-50 text-red-900 hover:bg-red-100 dark:border-red-500/50 dark:bg-red-950 dark:text-red-100 dark:hover:bg-red-900"
                  : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-500/50 dark:bg-amber-950 dark:text-amber-100 dark:hover:bg-amber-900"
              }`}
            >
              <span aria-hidden="true" className="mt-0.5 shrink-0 font-bold">
                {error ? "!" : "i"}
              </span>
              <span>
                <span className="sr-only">{error ? "Error: " : "Warning: "}</span>
                {problem.message}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

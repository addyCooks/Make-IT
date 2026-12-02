"use client";

import { useState } from "react";
import { DURATIONS, INTERVIEW_TOPICS } from "@/lib/ai/prompts";
import { useInterviewStore } from "@/store/interviewStore";
import { useUiStore } from "@/store/uiStore";
import { Modal } from "../menu/Modal";
import { showInterviewPanel } from "./interviewActions";

const field =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100";

/** "Practice interview": pick what to design (or write your own) and how long you have, then start the clock. */
export function StartDialog() {
  const close = useUiStore((state) => state.closeDialog);
  const start = useInterviewStore((state) => state.start);
  const [choice, setChoice] = useState<string>(INTERVIEW_TOPICS[0].id); // a topic id, or "custom"
  const [custom, setCustom] = useState("");
  const [minutes, setMinutes] = useState<number>(45);
  const [error, setError] = useState<string | null>(null);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const topic =
      choice === "custom"
        ? custom
        : (INTERVIEW_TOPICS.find((candidate) => candidate.id === choice)?.title ?? "");
    const result = start(topic, minutes);
    if (!result.ok) {
      setError(
        choice === "custom" && custom.trim() === ""
          ? "Write the topic you want to practise (3 to 120 characters)."
          : result.error,
      );
      return;
    }
    close();
    showInterviewPanel();
  }

  return (
    <Modal title="Practice interview" testId="interview-start-dialog" onClose={close}>
      <form onSubmit={submit}>
        <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-300">
          Pick what to design, draw it on the board, and press “Ask interviewer” for follow-up
          questions. At the end you get a score and feedback.
        </p>

        <fieldset className="mb-4">
          <legend className="mb-1 text-sm font-medium">Topic</legend>
          <div className="flex flex-col gap-1.5">
            {INTERVIEW_TOPICS.map((topic) => (
              <label key={topic.id} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="interview-topic"
                  data-testid={`interview-topic-${topic.id}`}
                  checked={choice === topic.id}
                  onChange={() => setChoice(topic.id)}
                  className="accent-indigo-500"
                />
                {topic.title}
              </label>
            ))}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="interview-topic"
                data-testid="interview-topic-custom-choice"
                checked={choice === "custom"}
                onChange={() => setChoice("custom")}
                className="accent-indigo-500"
              />
              My own topic
            </label>
            <input
              data-testid="interview-topic-custom"
              aria-label="Your own topic"
              value={custom}
              placeholder="for example: Design a parking app"
              maxLength={120}
              onFocus={() => setChoice("custom")}
              onChange={(event) => setCustom(event.target.value)}
              className={field}
            />
          </div>
        </fieldset>

        <fieldset className="mb-4">
          <legend className="mb-1 text-sm font-medium">Length</legend>
          <div className="flex gap-4">
            {DURATIONS.map((value) => (
              <label key={value} className="flex items-center gap-1.5 text-sm">
                <input
                  type="radio"
                  name="interview-minutes"
                  data-testid={`interview-minutes-${value}`}
                  checked={minutes === value}
                  onChange={() => setMinutes(value)}
                  className="accent-indigo-500"
                />
                {value} minutes
              </label>
            ))}
          </div>
        </fieldset>

        {error && (
          <p
            role="alert"
            data-testid="interview-start-error"
            className="mb-3 text-sm text-red-600 dark:text-red-400"
          >
            {error}
          </p>
        )}
        <p className="mb-3 text-xs text-zinc-500 dark:text-zinc-400">
          The AI reads a written description of your board (its boxes, arrows and words), not a
          picture. It is sent to the AI service when you press “Ask interviewer” or end the
          interview.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={close}
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-zinc-600 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            data-testid="interview-start"
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-500"
          >
            Start the clock
          </button>
        </div>
      </form>
    </Modal>
  );
}

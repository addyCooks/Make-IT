"use client";

import type { ErCode } from "@/lib/codegen/generate";
import { useCodeStore, type ErTab } from "@/store/codeStore";
import { copyText, downloadText } from "./codeActions";
import { CodeBox, panelButton, primaryPanelButton } from "./CodeBox";

const TABS: { id: ErTab; label: string; file: string }[] = [
  { id: "sql", label: "PostgreSQL", file: "schema.sql" },
  { id: "prisma", label: "Prisma", file: "schema.prisma" },
];

/** The two things an ER diagram turns into: a PostgreSQL script and a Prisma schema. */
export function ErView({ result }: { result: ErCode }) {
  const tab = useCodeStore((state) => state.tab);
  const setTab = useCodeStore((state) => state.setTab);
  const current = TABS.find((candidate) => candidate.id === tab) ?? TABS[0];
  const text = current.id === "sql" ? result.sql : result.prisma;

  return (
    <>
      <div role="tablist" aria-label="Kind of code" className="flex gap-1">
        {TABS.map((candidate) => (
          <button
            key={candidate.id}
            type="button"
            role="tab"
            aria-selected={candidate.id === current.id}
            data-testid={`code-tab-${candidate.id}`}
            onClick={() => setTab(candidate.id)}
            className={`rounded-lg px-3 py-1 text-sm focus-visible:outline-2 focus-visible:outline-indigo-500 ${
              candidate.id === current.id
                ? "bg-indigo-600 text-white"
                : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
            }`}
          >
            {candidate.label}
          </button>
        ))}
      </div>
      <CodeBox text={text} label={current.label} />
      <div className="flex justify-end gap-2">
        <button
          type="button"
          data-testid="code-copy"
          className={panelButton}
          onClick={() => void copyText(text)}
        >
          Copy
        </button>
        <button
          type="button"
          data-testid="code-download"
          className={primaryPanelButton}
          onClick={() => downloadText(text, current.file)}
        >
          Download {current.file}
        </button>
      </div>
    </>
  );
}

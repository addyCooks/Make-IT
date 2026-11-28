"use client";

import type { ComponentCode } from "@/lib/codegen/generate";
import { useCodeStore } from "@/store/codeStore";
import { copyText, downloadText, downloadZip } from "./codeActions";
import { CodeBox, panelButton, primaryPanelButton } from "./CodeBox";

/** The files of a component tree: the folders, one file to look at, and the whole lot as a zip. */
export function ComponentsView({ result }: { result: ComponentCode }) {
  const chosen = useCodeStore((state) => state.file);
  const selectFile = useCodeStore((state) => state.selectFile);
  // a file that is not there any more (it was renamed in the drawing) is replaced by the first one
  const file = result.files.find((candidate) => candidate.path === chosen) ?? result.files[0];
  const name = file.path.split("/").pop()!;

  return (
    <>
      <pre
        data-testid="code-folders"
        aria-label="Folders"
        className="max-h-40 overflow-auto rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs leading-relaxed whitespace-pre text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
      >
        {result.folders}
      </pre>
      <div role="list" aria-label="Files" className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
        {result.files.map((candidate) => {
          const selected = candidate.path === file.path;
          return (
            <button
              key={candidate.path}
              type="button"
              role="listitem"
              data-testid="code-file"
              data-path={candidate.path}
              aria-current={selected}
              title={candidate.path}
              onClick={() => selectFile(candidate.path)}
              className={`rounded-lg px-2.5 py-1 text-xs focus-visible:outline-2 focus-visible:outline-indigo-500 ${
                selected
                  ? "bg-indigo-600 text-white"
                  : "border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-600 dark:hover:bg-zinc-800"
              }`}
            >
              {candidate.path.split("/").pop()}
            </button>
          );
        })}
      </div>
      <CodeBox text={file.content} label={file.path} />
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          data-testid="code-copy"
          className={panelButton}
          onClick={() => void copyText(file.content)}
        >
          Copy
        </button>
        <button
          type="button"
          data-testid="code-download"
          className={panelButton}
          onClick={() => downloadText(file.content, name)}
        >
          Download {name}
        </button>
        <button
          type="button"
          data-testid="code-download-zip"
          className={primaryPanelButton}
          onClick={() => downloadZip(result.files, "components.zip")}
        >
          Download all (.zip)
        </button>
      </div>
    </>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { useSceneStore } from "@/store/sceneStore";
import { useThemeStore } from "@/store/themeStore";
import { useUiStore } from "@/store/uiStore";
import {
  exportableElements,
  loadFontCss,
  savePngFile,
  saveBoardFile,
  saveSvgFile,
  svgFor,
} from "./exportActions";
import { Modal } from "./Modal";

const button =
  "rounded-lg px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:cursor-not-allowed disabled:opacity-40";
const primary = `${button} bg-indigo-600 text-white hover:bg-indigo-700 disabled:hover:bg-indigo-600`;
const secondary = `${button} border border-zinc-300 hover:bg-zinc-100 disabled:hover:bg-transparent dark:border-zinc-600 dark:hover:bg-zinc-800`;

function Check({
  id,
  label,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={`flex items-center gap-2 text-sm ${disabled ? "opacity-50" : ""}`}>
      <input
        type="checkbox"
        data-testid={`export-${id}`}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 accent-indigo-500"
      />
      {label}
    </label>
  );
}

/**
 * The export dialog: choose the background, the theme, the scale and whether to use only the selected
 * elements, see a preview, and download a PNG, an SVG or a .makeit file.
 */
export function ExportDialog() {
  const close = useUiStore((state) => state.closeDialog);
  const selectedIds = useUiStore((state) => state.selectedIds);
  const elements = useSceneStore((state) => state.elements);
  const currentTheme = useThemeStore((state) => state.theme);

  const [background, setBackground] = useState(true);
  const [dark, setDark] = useState(currentTheme === "dark");
  const [selectionOnly, setSelectionOnly] = useState(false);
  const [scale, setScale] = useState(1);
  // an image cannot use the page's fonts, so the preview carries the handwriting font like the SVG does
  const [fontCss, setFontCss] = useState<Awaited<ReturnType<typeof loadFontCss>>>({});
  useEffect(() => {
    let stale = false;
    void loadFontCss().then((css) => {
      if (!stale) setFontCss(css);
    });
    return () => {
      stale = true;
    };
  }, []);

  const hasSelection = useMemo(() => {
    const chosen = new Set(selectedIds);
    return elements.some((element) => !element.isDeleted && chosen.has(element.id));
  }, [elements, selectedIds]);
  // choosing "only selected" and then losing the selection must not leave an empty export
  const onlySelected = selectionOnly && hasSelection;

  const theme = dark ? "dark" : "light";
  const list = useMemo(
    () => exportableElements(onlySelected),
    // the lists change with the scene or the selection, which the two values below stand for
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [elements, selectedIds, onlySelected],
  );
  const preview = useMemo(() => {
    const svg = svgFor(list, { background, theme, scale: 1 }, fontCss);
    return svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : null;
  }, [list, background, theme, fontCss]);
  const empty = list.length === 0;

  return (
    <Modal title="Export" testId="export-dialog" onClose={close}>
      <div className="mb-4 flex h-44 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800">
        {preview ? (
          // a data: URL of our own drawing, which next/image cannot optimise
          // eslint-disable-next-line @next/next/no-img-element
          <img
            data-testid="export-preview"
            src={preview}
            alt="Preview of the export"
            className="max-h-full max-w-full object-contain"
          />
        ) : (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Nothing to export: the board is empty.
          </p>
        )}
      </div>

      <div className="mb-4 flex flex-col gap-2">
        <Check id="background" label="Background" checked={background} onChange={setBackground} />
        <Check id="dark" label="Dark mode" checked={dark} onChange={setDark} />
        <Check
          id="selected"
          label="Only selected elements"
          checked={onlySelected}
          disabled={!hasSelection}
          onChange={setSelectionOnly}
        />
        <div role="radiogroup" aria-label="Scale" className="flex items-center gap-3 text-sm">
          <span>Scale</span>
          {[1, 2, 3].map((value) => (
            <label key={value} className="flex items-center gap-1">
              <input
                type="radio"
                name="export-scale"
                data-testid={`export-scale-${value}`}
                checked={scale === value}
                onChange={() => setScale(value)}
                className="accent-indigo-500"
              />
              {value}x
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          data-testid="export-rea"
          disabled={empty}
          className={secondary}
          onClick={() => saveBoardFile(list, onlySelected)}
        >
          .makeit file
        </button>
        <button
          type="button"
          data-testid="export-svg"
          disabled={empty}
          className={secondary}
          onClick={() => saveSvgFile(list, { background, theme, scale }, onlySelected)}
        >
          SVG
        </button>
        <button
          type="button"
          data-testid="export-png"
          disabled={empty}
          className={primary}
          onClick={() => savePngFile(list, { background, theme, scale }, onlySelected)}
        >
          PNG
        </button>
        <button type="button" data-testid="export-close" className={secondary} onClick={close}>
          Close
        </button>
      </div>
    </Modal>
  );
}

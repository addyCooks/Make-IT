import rough from "roughjs";
import type { SceneElement } from "@/lib/elements/types";
import type { Size } from "@/lib/geometry/viewport";
import { parseScene, serializeScene } from "@/lib/export/file";
import { exportFileName, type ExportKind } from "@/lib/export/names";
import { renderToCanvas, type PngOptions } from "@/lib/export/png";
import { elementsToSvg, type SvgDeps, type SvgOptions } from "@/lib/export/svg";
import { createBrowserRenderer } from "@/lib/render/browserRenderer";
import { createFontMetricsReader, createTextMeasurer } from "@/lib/render/textMeasure";
import { openBoard } from "@/store/boardActions";
import { useMessageStore } from "@/store/messageStore";
import { useSceneStore } from "@/store/sceneStore";
import { useUiStore } from "@/store/uiStore";

/** Files bigger than this are refused when opening: nobody drew that much by hand. */
const MAX_FILE_BYTES = 25 * 1024 * 1024;

/** The live elements to export: everything, or only the ones that are selected. */
export function exportableElements(selectionOnly: boolean): SceneElement[] {
  const { elements } = useSceneStore.getState();
  const chosen = new Set(useUiStore.getState().selectedIds);
  return elements.filter(
    (element) => !element.isDeleted && (!selectionOnly || chosen.has(element.id)),
  );
}

/** Hands a file to the browser as a download. */
function download(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function showError(text: string): void {
  useMessageStore.getState().show({ kind: "error", text });
}

/** The browser pieces the SVG export needs (measuring text and rough.js's generator). */
export function createBrowserSvgDeps(): SvgDeps {
  return {
    generator: rough.generator(),
    measureText: createTextMeasurer(),
    fontMetrics: createFontMetricsReader(),
  };
}

/** The SVG text for the elements, or null when there is nothing to draw. */
export function svgFor(elements: readonly SceneElement[], options: SvgOptions): string | null {
  return elementsToSvg(elements, options, createBrowserSvgDeps());
}

/** Saves the elements as a .rea file (what can be opened again later). */
export function saveReaFile(elements: readonly SceneElement[], selectionOnly: boolean): void {
  const text = serializeScene(elements);
  download(
    new Blob([text], { type: "application/json" }),
    exportFileName("rea", new Date(), { selection: selectionOnly }),
  );
}

export function saveSvgFile(
  elements: readonly SceneElement[],
  options: SvgOptions,
  selectionOnly: boolean,
): void {
  const svg = svgFor(elements, options);
  if (!svg) return showError("There is nothing to export: the board is empty.");
  download(
    new Blob([svg], { type: "image/svg+xml" }),
    exportFileName("svg", new Date(), { selection: selectionOnly }),
  );
}

export function savePngFile(
  elements: readonly SceneElement[],
  options: PngOptions,
  selectionOnly: boolean,
): void {
  const result = renderToCanvas(elements, options, {
    createCanvas: (width, height) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      return canvas;
    },
    createRenderer: createBrowserRenderer,
  });
  if (!result.ok) return showError(result.error);
  result.canvas.toBlob((blob) => {
    if (!blob) return showError("Your browser could not make the PNG picture.");
    download(blob, exportFileName("png", new Date(), { selection: selectionOnly }));
  }, "image/png");
}

/** Reads a file the person chose and, if it is a REA board, shows it. Otherwise says what is wrong. */
export async function importReaFile(file: File, screen: Size | null): Promise<void> {
  const messages = useMessageStore.getState();
  if (file.size > MAX_FILE_BYTES) {
    return showError(
      `Couldn't open "${file.name}": it is ${Math.round(file.size / 1024 / 1024)} MB, which is too big for a board.`,
    );
  }

  let text: string;
  try {
    text = await file.text();
  } catch {
    return showError(`Couldn't read "${file.name}". Try choosing the file again.`);
  }

  const result = parseScene(text);
  if (!result.ok) return showError(`Couldn't open "${file.name}": ${result.error}`);

  openBoard(result.elements, screen);
  const count = result.elements.length;
  messages.show({
    kind: "info",
    text: `Opened "${file.name}" (${count} ${count === 1 ? "element" : "elements"}). Ctrl+Z puts your old board back.`,
  });
}

export type { ExportKind };

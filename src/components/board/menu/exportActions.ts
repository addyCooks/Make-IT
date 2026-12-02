import rough from "roughjs";
import { refitTexts } from "@/lib/elements/refit";
import type { FontFamily, SceneElement } from "@/lib/elements/types";
import type { Size } from "@/lib/geometry/viewport";
import { parseScene, serializeScene } from "@/lib/export/file";
import { findFontFaceUrl, fontFaceCss } from "@/lib/export/fontEmbed";
import { exportFileName, type ExportKind } from "@/lib/export/names";
import { renderToCanvas, type PngOptions } from "@/lib/export/png";
import { elementsToSvg, type SvgDeps, type SvgOptions } from "@/lib/export/svg";
import { createBrowserRenderer } from "@/lib/render/browserRenderer";
import { ensureFontsLoaded } from "@/lib/render/fontLoader";
import { HAND_FONT_FAMILY } from "@/lib/render/fonts";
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
export function download(blob: Blob, fileName: string): void {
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

type FontCss = Partial<Record<FontFamily, string>>;
let fontCssPromise: Promise<FontCss> | null = null;

/**
 * The bundled handwriting font as @font-face text with the font file inside it, for putting in an SVG.
 * The file is found through the page's own stylesheets and fetched once. If anything goes wrong the
 * result is empty and the SVG simply names the font (it still works, with fallback fonts).
 */
export function loadFontCss(): Promise<FontCss> {
  fontCssPromise ??= (async (): Promise<FontCss> => {
    try {
      const url = findFontFaceUrl(document.styleSheets, HAND_FONT_FAMILY, document.baseURI);
      if (!url) return {};
      const response = await fetch(url);
      if (!response.ok) return {};
      const bytes = new Uint8Array(await response.arrayBuffer());
      return { hand: fontFaceCss(HAND_FONT_FAMILY, bytes) };
    } catch {
      return {};
    }
  })();
  return fontCssPromise;
}

/** The browser pieces the SVG export needs (measuring text, rough.js's generator and the fonts to carry). */
export function createBrowserSvgDeps(fontCss: FontCss = {}): SvgDeps {
  return {
    generator: rough.generator(),
    measureText: createTextMeasurer(),
    fontMetrics: createFontMetricsReader(),
    fontCss,
  };
}

/** The SVG text for the elements, or null when there is nothing to draw. */
export function svgFor(
  elements: readonly SceneElement[],
  options: SvgOptions,
  fontCss: FontCss = {},
): string | null {
  return elementsToSvg(elements, options, createBrowserSvgDeps(fontCss));
}

/** Saves the elements as a .makeit file (what can be opened again later). */
export function saveBoardFile(elements: readonly SceneElement[], selectionOnly: boolean): void {
  const text = serializeScene(elements);
  download(
    new Blob([text], { type: "application/json" }),
    exportFileName("makeit", new Date(), { selection: selectionOnly }),
  );
}

export async function saveSvgFile(
  elements: readonly SceneElement[],
  options: SvgOptions,
  selectionOnly: boolean,
): Promise<void> {
  const svg = svgFor(elements, options, await loadFontCss());
  if (!svg) return showError("There is nothing to export: the board is empty.");
  download(
    new Blob([svg], { type: "image/svg+xml" }),
    exportFileName("svg", new Date(), { selection: selectionOnly }),
  );
}

export async function savePngFile(
  elements: readonly SceneElement[],
  options: PngOptions,
  selectionOnly: boolean,
): Promise<void> {
  await ensureFontsLoaded(document.fonts); // the canvas draws text with the font only once it has loaded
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

/** Reads a file the person chose and, if it is a Make IT board, shows it. Otherwise says what is wrong. */
export async function importBoardFile(file: File, screen: Size | null): Promise<void> {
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

  // text boxes made with another font are fitted to the one the board uses now
  await ensureFontsLoaded(document.fonts);
  openBoard(refitTexts(result.elements, createTextMeasurer()), screen);
  const count = result.elements.length;
  messages.show({
    kind: "info",
    text: `Opened "${file.name}" (${count} ${count === 1 ? "element" : "elements"}). Ctrl+Z puts your old board back.`,
  });
}

export type { ExportKind };

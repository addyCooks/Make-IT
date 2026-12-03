"use client";

import { useMemo, useState } from "react";
import { createTextMeasurer } from "@/lib/render/textMeasure";
import {
  BACKGROUND_COLORS,
  EDGE_OPTIONS,
  FILL_STYLE_OPTIONS,
  FONT_FAMILY_OPTIONS,
  FONT_SIZE_OPTIONS,
  ROUGHNESS_OPTIONS,
  STROKE_COLORS,
  STROKE_STYLE_OPTIONS,
  STROKE_WIDTH_OPTIONS,
} from "@/lib/style/options";
import {
  commonStyle,
  MIXED,
  newElementStyle,
  type StyleChange,
  type StyleSummary,
} from "@/lib/style/properties";
import { NOTE_COLORS } from "@/lib/style/notes";
import { elementTypeForTool } from "@/lib/tools/tools";
import { useSceneStore } from "@/store/sceneStore";
import { applyRandomFill, applyStyle } from "@/store/styleActions";
import { useUiStore } from "@/store/uiStore";
import { ColorField } from "./ColorField";
import { OpacitySlider, OptionRow } from "./PanelControls";

interface PanelModel {
  summary: StyleSummary | null;
  choosing: boolean;
  notesOnly: boolean;
}

/**
 * The panel on the right for changing how things look. With elements selected it changes all of them
 * (and shows MIXED where they differ); with a drawing tool picked and nothing selected it sets the
 * style for the next shape. It only shows the settings that mean something for what is selected:
 * a line has no fill, only text has a font.
 */
export function PropertiesPanel() {
  const tool = useUiStore((state) => state.activeTool);
  const selectedIds = useUiStore((state) => state.selectedIds);
  const lastStyle = useUiStore((state) => state.lastStyle);
  const randomFill = useUiStore((state) => state.randomFill);
  const elements = useSceneStore((state) => state.elements);
  const measure = useMemo(() => createTextMeasurer(), []);
  // on a phone the panel would cover the drawing, so it stays shut until the "Style" button is pressed
  const [openOnPhone, setOpenOnPhone] = useState(false);

  // `choosing` is true when the panel is setting the style of the next shape (a tool is picked, nothing is selected);
  // `notesOnly` when everything it changes is a sticky note, which has the six pastel papers and no stroke
  const { summary, choosing, notesOnly }: PanelModel = useMemo(() => {
    const chosen = new Set(selectedIds);
    const selected = elements.filter((el) => !el.isDeleted && chosen.has(el.id));
    if (selected.length > 0) {
      return {
        summary: commonStyle(selected),
        choosing: false,
        notesOnly: selected.every((el) => el.type === "sticky"),
      };
    }
    const type = elementTypeForTool(tool);
    return {
      summary: type ? newElementStyle(type, lastStyle) : null,
      choosing: true,
      notesOnly: type === "sticky",
    };
  }, [elements, selectedIds, tool, lastStyle]);

  if (!summary) return null;
  const change = (next: StyleChange) => applyStyle(next, measure);
  // while the next shapes are random, no single background is "the" background, so no swatch is pressed
  const randomNext = choosing && randomFill;
  const background = randomNext ? MIXED : summary.backgroundColor;

  return (
    <>
      <button
        type="button"
        data-testid="style-toggle"
        aria-expanded={openOnPhone}
        aria-controls="properties-panel"
        onClick={() => setOpenOnPhone((value) => !value)}
        className="absolute top-28 right-2 z-10 h-10 rounded-xl border border-zinc-300 bg-white/90 px-3 text-sm font-medium text-zinc-700 shadow-sm backdrop-blur hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-indigo-500 sm:hidden dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-200 dark:hover:bg-zinc-800"
      >
        Style
      </button>
      <div
        id="properties-panel"
        role="region"
        aria-label="Properties"
        data-testid="properties-panel"
        className={`motion-slide-in absolute top-40 right-2 max-h-[calc(100%-19rem)] w-56 flex-col sm:top-20 sm:right-4 sm:flex sm:max-h-[calc(100%-13rem)] xl:max-h-[calc(100%-9rem)] ${openOnPhone ? "flex" : "hidden"} gap-3 overflow-y-auto rounded-xl border border-zinc-300 bg-white/95 p-3 shadow-sm backdrop-blur dark:border-zinc-700 dark:bg-zinc-900/95`}
      >
        {summary.strokeColor !== undefined && (
          <ColorField
            label="Stroke"
            testPrefix="stroke"
            colors={STROKE_COLORS}
            value={summary.strokeColor}
            onChange={(strokeColor) => change({ strokeColor })}
          />
        )}
        {summary.backgroundColor !== undefined && (
          <ColorField
            label="Background"
            testPrefix="background"
            colors={notesOnly ? NOTE_COLORS : BACKGROUND_COLORS}
            plain={notesOnly}
            value={background ?? MIXED}
            onChange={(backgroundColor) => change({ backgroundColor })}
            randomSwatch={{ pressed: randomNext, onChoose: () => applyRandomFill() }}
          />
        )}
        {summary.fillStyle !== undefined && background !== "transparent" && (
          <OptionRow
            label="Fill"
            property="fillStyle"
            options={FILL_STYLE_OPTIONS}
            value={summary.fillStyle}
            onChange={(fillStyle) => change({ fillStyle })}
          />
        )}
        {summary.strokeWidth !== undefined && (
          <OptionRow
            label="Stroke width"
            property="strokeWidth"
            options={STROKE_WIDTH_OPTIONS}
            value={summary.strokeWidth}
            onChange={(strokeWidth) => change({ strokeWidth })}
          />
        )}
        {summary.strokeStyle !== undefined && (
          <OptionRow
            label="Stroke style"
            property="strokeStyle"
            options={STROKE_STYLE_OPTIONS}
            value={summary.strokeStyle}
            onChange={(strokeStyle) => change({ strokeStyle })}
          />
        )}
        {summary.roughness !== undefined && (
          <OptionRow
            label="Sloppiness"
            property="roughness"
            options={ROUGHNESS_OPTIONS}
            value={summary.roughness}
            onChange={(roughness) => change({ roughness })}
          />
        )}
        {summary.edges !== undefined && (
          <OptionRow
            label="Edges"
            property="edges"
            options={EDGE_OPTIONS}
            value={summary.edges}
            onChange={(edges) => change({ edges })}
          />
        )}
        {summary.fontFamily !== undefined && (
          <OptionRow
            label="Font"
            property="fontFamily"
            options={FONT_FAMILY_OPTIONS}
            value={summary.fontFamily}
            onChange={(fontFamily) => change({ fontFamily })}
          />
        )}
        {summary.fontSize !== undefined && (
          <OptionRow
            label="Font size"
            property="fontSize"
            options={FONT_SIZE_OPTIONS}
            value={summary.fontSize}
            onChange={(fontSize) => change({ fontSize })}
          />
        )}
        {summary.opacity !== undefined && (
          <OpacitySlider value={summary.opacity} onChange={(opacity) => change({ opacity })} />
        )}
      </div>
    </>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { TEXT_DEFAULTS } from "@/lib/elements/create";
import type { TextElement } from "@/lib/elements/types";
import { sceneToScreen } from "@/lib/geometry/viewport";
import { fontStack, fontString } from "@/lib/render/fonts";
import { layoutText } from "@/lib/render/textLayout";
import { createFontMetricsReader, createTextMeasurer } from "@/lib/render/textMeasure";
import { newElementStyle } from "@/lib/style/properties";
import { themeColor } from "@/lib/style/theme";
import { finishTextEdit } from "@/lib/tools/text";
import { useHistoryStore } from "@/store/historyStore";
import { useSceneStore } from "@/store/sceneStore";
import { useThemeStore } from "@/store/themeStore";
import { useUiStore, type TextEditing } from "@/store/uiStore";
import { useViewportStore } from "@/store/viewportStore";
import { NoteEditor } from "./NoteEditor";

/** The editor that appears on top of the canvas while text (or a sticky note) is being typed. */
export function TextEditor() {
  const editing = useUiStore((state) => state.textEditing);
  if (!editing) return null;
  // a new key for every edit, so each one starts with fresh state
  const key = `${editing.elementId ?? "new"}:${editing.x}:${editing.y}`;
  if (editing.note) return <NoteEditor key={key} editing={{ ...editing, note: editing.note }} />;
  return <TextField key={key} editing={editing} />;
}

function TextField({ editing }: { editing: TextEditing }) {
  const viewport = useViewportStore((state) => state.viewport);
  const zoom = viewport.zoom;
  const [value, setValue] = useState(editing.initialText);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const finished = useRef(false);
  const measure = useMemo(() => createTextMeasurer(), []);
  const readFontMetrics = useMemo(() => createFontMetricsReader(), []);

  // Which text element this is, or null for a new one. Read once: the element is hidden while edited.
  const existing = useMemo(() => {
    if (editing.elementId === null) return null;
    const found = useSceneStore.getState().elements.find((el) => el.id === editing.elementId);
    return found?.type === "text" ? found : null;
  }, [editing.elementId]);

  // a text that is being edited keeps its own look; a new one starts with the style used last
  const lastStyle = useUiStore((state) => state.lastStyle);
  const theme = useThemeStore((state) => state.theme);
  const style: Pick<TextElement, "fontSize" | "fontFamily" | "lineHeight" | "strokeColor"> = {
    fontSize: existing?.fontSize ?? lastStyle.fontSize,
    fontFamily: existing?.fontFamily ?? lastStyle.fontFamily,
    lineHeight: existing?.lineHeight ?? TEXT_DEFAULTS.lineHeight,
    strokeColor: existing?.strokeColor ?? lastStyle.strokeColor,
  };
  const font = fontString(style.fontFamily, style.fontSize);
  const measureLine = (line: string) => measure(line, font);
  const layout = layoutText(value, style.fontSize, style.lineHeight, measureLine);

  // A font's own height can be more than its line height, so the last line hangs a few pixels out of
  // the bottom of a box that is only as tall as the lines. The browser then scrolls the text up by
  // that much to keep the caret in view, and the text would jump when the editor closes. Reserving
  // exactly that overhang as padding means nothing overflows and nothing scrolls.
  const { ascent, descent } = readFontMetrics(font);
  const overhang = Math.max(0, (ascent + descent - layout.lineHeightPx) / 2);

  useEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length); // caret at the end
  }, []);

  /** Saves the text (or drops it) and closes the editor. Runs once, whichever way the editor closes. */
  const finish = () => {
    if (finished.current) return;
    finished.current = true;

    const scene = useSceneStore.getState();
    const result = finishTextEdit({
      existing,
      at: { x: editing.x, y: editing.y },
      text: fieldRef.current?.value ?? value,
      measureLine,
      style: newElementStyle("text", lastStyle),
    });
    useHistoryStore.getState().batch(() => {
      if (result.type === "create") scene.addElement(result.element);
      else if (result.type === "update") scene.updateElement(result.id, result.changes);
      else if (result.type === "delete") scene.deleteElement(result.id);
    });

    const ui = useUiStore.getState();
    ui.stopTextEditing();
    ui.resetTool(); // like after any other element, go back to Selection
    if (result.type === "create") ui.setSelection([result.element.id]); // and select the new text
  };

  const origin = sceneToScreen(viewport, { x: editing.x, y: editing.y });

  return (
    <textarea
      ref={fieldRef}
      data-testid="text-editor"
      aria-label="Text"
      value={value}
      wrap="off"
      spellCheck={false}
      onChange={(event) => setValue(event.target.value)}
      onBlur={finish}
      onKeyDown={(event) => {
        // Escape or Ctrl/Cmd + Enter finish; plain Enter and Shift + Enter make a new line
        if (event.key === "Escape" || ((event.ctrlKey || event.metaKey) && event.key === "Enter")) {
          event.preventDefault();
          finish();
        }
      }}
      className="absolute m-0 resize-none overflow-hidden border-0 bg-transparent p-0 whitespace-pre outline-1 outline-indigo-500/70 outline-dashed"
      style={{
        left: origin.x,
        top: origin.y,
        // the box is as big as its text, drawn at the current zoom, with room for the caret
        width: layout.width * zoom + 6,
        height: (layout.height + overhang) * zoom,
        paddingBottom: overhang * zoom,
        // not the `font` shorthand: it would reset the line height whenever the zoom changes
        fontSize: style.fontSize * zoom,
        fontFamily: fontStack(style.fontFamily),
        lineHeight: `${layout.lineHeightPx * zoom}px`,
        color: themeColor(style.strokeColor, theme),
      }}
    />
  );
}

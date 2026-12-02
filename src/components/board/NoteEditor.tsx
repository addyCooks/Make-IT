"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { NOTE_SIZE } from "@/lib/elements/create";
import { sceneToScreen } from "@/lib/geometry/viewport";
import { fontStack, fontString } from "@/lib/render/fonts";
import { NOTE_RADIUS, NOTE_SHADOW } from "@/lib/render/notePaint";
import { NOTE_PADDING, layoutNote } from "@/lib/render/noteText";
import { createTextMeasurer } from "@/lib/render/textMeasure";
import { noteInk, paperColor } from "@/lib/style/notes";
import { finishNoteEdit } from "@/lib/tools/note";
import { useHistoryStore } from "@/store/historyStore";
import { useSceneStore } from "@/store/sceneStore";
import { useUiStore, type TextEditing } from "@/store/uiStore";
import { useViewportStore } from "@/store/viewportStore";

/**
 * The editor for a sticky note: the note's own paper (colour, tilt, shadow) with a text field on it, drawn over the canvas
 * while the words are typed. The letters get smaller as more words are typed, exactly as the canvas will draw them
 * afterwards, so nothing jumps when the editor closes.
 */
export function NoteEditor({
  editing,
}: {
  editing: TextEditing & { note: { background: string; angle: number } };
}) {
  const viewport = useViewportStore((state) => state.viewport);
  const zoom = viewport.zoom;
  const [value, setValue] = useState(editing.initialText);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const finished = useRef(false);
  const measure = useMemo(() => createTextMeasurer(), []);

  // Which note this is, or null for a new one. Read once: the note is hidden while it is edited.
  const existing = useMemo(() => {
    if (editing.elementId === null) return null;
    const found = useSceneStore.getState().elements.find((el) => el.id === editing.elementId);
    return found?.type === "sticky" ? found : null;
  }, [editing.elementId]);
  const lastFont = useUiStore((state) => state.lastStyle.fontFamily);

  const fontFamily = existing?.fontFamily ?? lastFont;
  const width = existing?.width ?? NOTE_SIZE;
  const height = existing?.height ?? NOTE_SIZE;
  const paper = paperColor(editing.note.background);
  const layout = layoutNote(value, { width, height }, (line, size) =>
    measure(line, fontString(fontFamily, size)),
  );

  useEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length); // caret at the end
  }, []);

  /** Saves the words (or drops the note) and closes the editor. Runs once, whichever way the editor closes. */
  const finish = () => {
    if (finished.current) return;
    finished.current = true;

    const scene = useSceneStore.getState();
    const result = finishNoteEdit({
      existing,
      at: { x: editing.x, y: editing.y },
      text: fieldRef.current?.value ?? value,
      background: editing.note.background,
      angle: editing.note.angle,
      fontFamily: lastFont,
    });
    useHistoryStore.getState().batch(() => {
      if (result.type === "create") scene.addElement(result.element);
      else if (result.type === "update") scene.updateElement(result.id, result.changes);
      else if (result.type === "delete") scene.deleteElement(result.id);
    });

    const ui = useUiStore.getState();
    ui.stopTextEditing();
    ui.resetTool(); // like after any other element, go back to Selection
    if (result.type === "create")
      ui.setSelection([result.element.id]); // and select the new note
    else if (result.type === "update") ui.setSelection([result.id]);
  };

  const origin = sceneToScreen(viewport, { x: editing.x, y: editing.y });
  const padding = NOTE_PADDING * zoom;

  return (
    <div
      data-testid="note-editor-paper"
      // a brand-new note pops onto the board when it is made (an existing one just opens for editing)
      className={editing.elementId ? "absolute" : "motion-pop absolute"}
      style={{
        left: origin.x,
        top: origin.y,
        width: width * zoom,
        height: height * zoom,
        borderRadius: NOTE_RADIUS * zoom,
        backgroundColor: paper,
        boxShadow: `0 ${NOTE_SHADOW.offsetY * zoom}px ${NOTE_SHADOW.blur * zoom}px ${NOTE_SHADOW.color}`,
        // turns about its own middle, like the note on the canvas (the separate `rotate` property, so the pop-in's
        // transform does not undo it)
        rotate: `${editing.note.angle}rad`,
        transformOrigin: "50% 50%",
      }}
    >
      <textarea
        ref={fieldRef}
        data-testid="note-editor"
        aria-label="Sticky note"
        value={value}
        placeholder="Write something…"
        spellCheck={false}
        onChange={(event) => setValue(event.target.value)}
        onBlur={finish}
        onKeyDown={(event) => {
          // Escape or Ctrl/Cmd + Enter finish; plain Enter and Shift + Enter make a new line
          if (
            event.key === "Escape" ||
            ((event.ctrlKey || event.metaKey) && event.key === "Enter")
          ) {
            event.preventDefault();
            finish();
          }
        }}
        className="absolute m-0 resize-none overflow-y-auto border-0 bg-transparent p-0 outline-none placeholder:opacity-50"
        style={{
          left: padding,
          top: padding,
          width: (width - 2 * NOTE_PADDING) * zoom,
          height: (height - 2 * NOTE_PADDING) * zoom,
          fontSize: layout.fontSize * zoom,
          fontFamily: fontStack(fontFamily),
          lineHeight: `${layout.lineHeightPx * zoom}px`,
          color: noteInk(paper),
          caretColor: noteInk(paper),
        }}
      />
    </div>
  );
}

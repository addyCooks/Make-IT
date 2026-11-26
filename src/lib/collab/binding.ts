import * as Y from "yjs";
import type { SceneElement } from "@/lib/elements/types";
import {
  LOCAL_ORIGIN,
  getSceneDoc,
  isOwnOrigin,
  orderedIds,
  readElement,
  readScene,
  writeScene,
  type SceneDoc,
} from "./sceneDoc";

/** What the binding needs from whoever shows the elements (the scene store). */
export interface SceneHost {
  getElements: () => readonly SceneElement[];
  setElements: (elements: readonly SceneElement[]) => void;
}

export interface SceneBinding {
  /** The document that is the source of truth right now. */
  readonly doc: Y.Doc;
  readonly scene: SceneDoc;
  /**
   * This browser changed the elements to `next`: write the difference to what the document holds
   * into the document. (The host already shows `next`, so nothing is handed back.) The binding
   * remembers the list the document stands for, so this also puts things right if the host's list was
   * swapped without telling it.
   */
  write: (next: readonly SceneElement[]) => void;
  /**
   * Says which origin the writes get (LOCAL_ORIGIN unless told otherwise). The undo history uses
   * this to keep changes made outside an undo step out of the history.
   */
  setOriginProvider: (provider: () => unknown) => void;
  /** Makes another document the source of truth. The host shows what it holds. */
  attach: (doc: Y.Doc) => void;
  /** Called after every `attach` (for example by the undo manager, which belongs to one document). */
  onAttach: (listener: (scene: SceneDoc) => void) => () => void;
  dispose: () => void;
}

/**
 * Keeps the host's list of elements and a Yjs document in step. Changes made here are written into
 * the document by `write`; changes that arrive in the document from anywhere else (other people, the
 * saved copy, the undo manager) are read back into the host, once per change, looking only at the
 * elements that were touched, so elements that did not change stay the very same objects.
 */
export function createSceneBinding(host: SceneHost, initialDoc: Y.Doc = new Y.Doc()): SceneBinding {
  let scene = getSceneDoc(initialDoc);
  /** The list of elements that the document stands for right now. */
  let synced: readonly SceneElement[] = [];
  let stopListening: () => void = () => {};
  const attachListeners = new Set<(scene: SceneDoc) => void>();
  let originProvider: () => unknown = () => LOCAL_ORIGIN;

  /** Brings the host up to date with the document, reading only the elements named in `touched`. */
  function pull(target: SceneDoc, touched: ReadonlySet<string>): void {
    const previous = host.getElements();
    const before = new Map(previous.map((element) => [element.id, element]));
    const next: SceneElement[] = [];
    for (const id of orderedIds(target)) {
      const known = before.get(id);
      const element =
        known && !touched.has(id) ? known : readElement(id, target.elements.get(id), known);
      if (element) next.push(element);
    }
    const same = next.length === previous.length && next.every((el, i) => el === previous[i]);
    synced = next;
    if (!same) host.setElements(next);
  }

  function listen(target: SceneDoc): () => void {
    let touched = new Set<string>();
    let dirty = false;

    const onElements = (events: Array<Y.YEvent<Y.AbstractType<unknown>>>, tr: Y.Transaction) => {
      if (isOwnOrigin(tr.origin)) return;
      dirty = true;
      for (const event of events) {
        if (event.path.length === 0) {
          (event as unknown as Y.YMapEvent<unknown>).keysChanged.forEach((key) => touched.add(key));
        } else {
          touched.add(String(event.path[0]));
        }
      }
    };
    const onOrder = (_event: Y.YArrayEvent<string>, tr: Y.Transaction) => {
      if (!isOwnOrigin(tr.origin)) dirty = true;
    };
    // all observers of a change have run by now, so a change that touches many elements is one update
    const onAfterTransaction = () => {
      if (!dirty) return;
      const ids = touched;
      dirty = false;
      touched = new Set();
      pull(target, ids);
    };

    target.elements.observeDeep(onElements);
    target.order.observe(onOrder);
    target.doc.on("afterTransaction", onAfterTransaction);
    return () => {
      target.elements.unobserveDeep(onElements);
      target.order.unobserve(onOrder);
      target.doc.off("afterTransaction", onAfterTransaction);
    };
  }

  stopListening = listen(scene);

  return {
    get doc() {
      return scene.doc;
    },
    get scene() {
      return scene;
    },
    write(next) {
      writeScene(scene, synced, next, originProvider());
      synced = next;
    },
    setOriginProvider(provider) {
      originProvider = provider;
    },
    attach(doc) {
      stopListening();
      scene = getSceneDoc(doc);
      stopListening = listen(scene);
      const current = host.getElements();
      const shown = readScene(scene, current);
      synced = shown;
      if (shown !== current) host.setElements(shown);
      attachListeners.forEach((listener) => listener(scene));
    },
    onAttach(listener) {
      attachListeners.add(listener);
      return () => void attachListeners.delete(listener);
    },
    dispose() {
      stopListening();
      attachListeners.clear();
    },
  };
}

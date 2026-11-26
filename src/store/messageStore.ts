import { create } from "zustand";

export interface Message {
  /** A new number for every message, so a message shown again is noticed again. */
  id: number;
  kind: "error" | "info";
  text: string;
  /** What the message is about, so something that fixes it can take it away (see dismissTag). */
  tag?: string;
}

interface MessageState {
  message: Message | null;
  nextId: number;
}

interface MessageActions {
  /** Shows a message, replacing the one that is showing. */
  show: (message: Omit<Message, "id">) => void;
  dismiss: () => void;
  /** Takes the message away, but only if it has this tag. */
  dismissTag: (tag: string) => void;
}

export const initialMessageState: MessageState = { message: null, nextId: 1 };

/** The one message on screen at a time: import errors, save problems, and so on. */
export const useMessageStore = create<MessageState & MessageActions>((set) => ({
  ...initialMessageState,
  show: (message) =>
    set((state) => ({ message: { ...message, id: state.nextId }, nextId: state.nextId + 1 })),
  dismiss: () => set({ message: null }),
  dismissTag: (tag) => set((state) => (state.message?.tag === tag ? { message: null } : state)),
}));

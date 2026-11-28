import { create } from "zustand";
import { describeDiagram } from "@/lib/ai/diagramText";
import { DURATIONS, cleanTopic } from "@/lib/ai/prompts";
import type { InterviewScore } from "@/lib/ai/score";
import type { InterviewContext } from "@/lib/ai/types";
import { isScore, requestQuestion, requestScore } from "@/lib/interview/api";
import { minutesLeft } from "@/lib/interview/time";
import { useSceneStore } from "./sceneStore";

export type InterviewStatus = "idle" | "running" | "scoring" | "finished";

/** One thing said in the chat. */
export interface ChatEntry {
  id: string;
  role: "interviewer" | "candidate";
  text: string;
  /** When it was said (milliseconds on the clock). */
  at: number;
}

interface InterviewState {
  /** Is the interview panel open on the right? */
  panelOpen: boolean;
  status: InterviewStatus;
  topic: string;
  totalMinutes: number;
  startedAt: number;
  endsAt: number;
  /** When the interview was finished and scored, or null. */
  endedAt: number | null;
  chat: ChatEntry[];
  /** Waiting for the interviewer's question. */
  asking: boolean;
  /** The last thing that went wrong, in words. */
  error: string | null;
  score: InterviewScore | null;
  /** The board as the AI saw it when it was scored. */
  boardText: string;
}

interface InterviewActions {
  setPanelOpen: (open: boolean) => void;
  /** Starts an interview and its clock. */
  start: (topic: string, minutes: number) => { ok: true } | { ok: false; error: string };
  /** Asks the interviewer for the next question, with the board as it is now. */
  ask: () => Promise<void>;
  /** Adds the candidate's reply to the chat. */
  reply: (text: string) => void;
  /** Ends the interview and asks for the score. */
  finish: () => Promise<void>;
  /** Puts the interview away (running or finished) and closes the panel. */
  reset: () => void;
  clearError: () => void;
  /** Brings back an interview that was kept in this browser (after a reload). */
  hydrate: () => void;
}

export const initialInterviewState: InterviewState = {
  panelOpen: false,
  status: "idle",
  topic: "",
  totalMinutes: 0,
  startedAt: 0,
  endsAt: 0,
  endedAt: null,
  chat: [],
  asking: false,
  error: null,
  score: null,
  boardText: "",
};

// ---------------------------------------------------------------------------------------------
// The things that are different in the tests: the server, the clock, the board and the storage
// ---------------------------------------------------------------------------------------------

interface KeyValueStore {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

interface Deps {
  fetch: typeof fetch;
  now: () => number;
  /** The board as text, as it is right now. */
  describeBoard: () => string;
  /** Where the interview is kept over a reload; null when there is none. */
  storage: KeyValueStore | null;
}

function browserStorage(): KeyValueStore | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // blocked storage: the interview still works, it just is not kept over a reload
  }
}

const defaultDeps = (): Deps => ({
  fetch: (...args) => fetch(...args),
  now: () => Date.now(),
  describeBoard: () => describeDiagram(useSceneStore.getState().elements),
  storage: browserStorage(),
});

let deps: Deps = defaultDeps();

export function configureInterview(changes: Partial<Deps>): void {
  deps = { ...deps, ...changes };
}

export function resetInterviewDeps(): void {
  deps = defaultDeps();
}

// ---------------------------------------------------------------------------------------------

export const INTERVIEW_STORAGE_KEY = "rea-interview";
const STORAGE_VERSION = 1;
const MAX_REPLY = 1_200;
/** The server takes at most 60 lines of chat and 20,000 characters of board. */
const MAX_CHAT_SENT = 60;
const MAX_BOARD_SENT = 19_000;

const fitBoard = (text: string) =>
  text.length > MAX_BOARD_SENT ? `${text.slice(0, MAX_BOARD_SENT - 20)}\n(cut for length)` : text;

function persist(state: InterviewState): void {
  try {
    if (!deps.storage) return;
    const { status, topic, totalMinutes, startedAt, endsAt, endedAt, chat, score, boardText } =
      state;
    deps.storage.setItem(
      INTERVIEW_STORAGE_KEY,
      JSON.stringify({
        v: STORAGE_VERSION,
        status,
        topic,
        totalMinutes,
        startedAt,
        endsAt,
        endedAt,
        chat,
        score,
        boardText,
      }),
    );
  } catch {
    // the interview goes on without being kept
  }
}

function isChatEntry(value: unknown): value is ChatEntry {
  const entry = value as Record<string, unknown> | null;
  return (
    typeof entry === "object" &&
    entry !== null &&
    typeof entry.id === "string" &&
    (entry.role === "interviewer" || entry.role === "candidate") &&
    typeof entry.text === "string" &&
    typeof entry.at === "number"
  );
}

/** What was kept, if it is something this version wrote and makes sense. */
function readKept(): Partial<InterviewState> | null {
  try {
    const raw = deps.storage?.getItem(INTERVIEW_STORAGE_KEY);
    if (!raw) return null;
    const kept = JSON.parse(raw) as Record<string, unknown> | null;
    if (typeof kept !== "object" || kept === null || kept.v !== STORAGE_VERSION) return null;
    const status = kept.status;
    if (status !== "running" && status !== "scoring" && status !== "finished") return null;
    const topic = cleanTopic(kept.topic);
    if (
      topic === null ||
      typeof kept.totalMinutes !== "number" ||
      typeof kept.startedAt !== "number" ||
      typeof kept.endsAt !== "number" ||
      !Array.isArray(kept.chat) ||
      !kept.chat.every(isChatEntry) ||
      typeof kept.boardText !== "string"
    ) {
      return null;
    }
    const score = kept.score === null ? null : isScore(kept.score) ? kept.score : undefined;
    if (score === undefined || (status === "finished" && score === null)) return null;
    return {
      // a score that was being asked for when the page closed has to be asked for again
      status: status === "scoring" ? "running" : status,
      topic,
      totalMinutes: kept.totalMinutes,
      startedAt: kept.startedAt,
      endsAt: kept.endsAt,
      endedAt: typeof kept.endedAt === "number" ? kept.endedAt : null,
      chat: kept.chat,
      score,
      boardText: kept.boardText,
    };
  } catch {
    return null;
  }
}

/**
 * The practice interview: a topic, a clock, a chat with the AI interviewer and, at the end, a score. Asking the
 * AI goes through the app's own routes (see lib/interview/api), which hold the key. The interview is kept in this
 * browser as it goes, so a reload does not lose it.
 */
export const useInterviewStore = create<InterviewState & InterviewActions>((set, get) => {
  const context = (): InterviewContext => {
    const { topic, totalMinutes, endsAt, chat } = get();
    return {
      topic,
      totalMinutes,
      minutesLeft: Math.min(totalMinutes, minutesLeft(endsAt, deps.now())),
      diagramText: fitBoard(deps.describeBoard()),
      chat: chat.slice(-MAX_CHAT_SENT).map(({ role, text }) => ({ role, text })),
    };
  };

  const say = (role: ChatEntry["role"], text: string) => {
    const at = deps.now();
    set((state) => ({
      chat: [...state.chat, { id: `${at}-${state.chat.length}`, role, text, at }],
    }));
    persist(get());
  };

  return {
    ...initialInterviewState,

    setPanelOpen: (panelOpen) => set({ panelOpen }),

    start: (topic, minutes) => {
      if (get().status === "running" || get().status === "scoring") {
        return { ok: false, error: "An interview is already running." };
      }
      const clean = cleanTopic(topic);
      if (clean === null) return { ok: false, error: "The topic must be 3 to 120 characters." };
      if (!(DURATIONS as readonly number[]).includes(minutes)) {
        return { ok: false, error: `The interview must be ${DURATIONS.join(", ")} minutes long.` };
      }
      const now = deps.now();
      set({
        ...initialInterviewState,
        panelOpen: true,
        status: "running",
        topic: clean,
        totalMinutes: minutes,
        startedAt: now,
        endsAt: now + minutes * 60_000,
      });
      persist(get());
      return { ok: true };
    },

    ask: async () => {
      if (get().status !== "running" || get().asking) return;
      set({ asking: true, error: null });
      const result = await requestQuestion(context(), deps.fetch);
      if (get().status !== "running") return; // the interview was put away meanwhile
      set({ asking: false });
      if (result.ok) say("interviewer", result.question);
      else set({ error: result.error.message });
    },

    reply: (text) => {
      const clean = text.trim().slice(0, MAX_REPLY);
      if (get().status !== "running" || clean === "") return;
      say("candidate", clean);
    },

    finish: async () => {
      if (get().status !== "running") return;
      set({ status: "scoring", error: null });
      const request = context();
      const result = await requestScore(request, deps.fetch);
      if (get().status !== "scoring") return; // put away meanwhile
      if (result.ok) {
        set({
          status: "finished",
          score: result.score,
          endedAt: deps.now(),
          boardText: request.diagramText,
        });
        persist(get());
      } else {
        set({ status: "running", error: result.error.message });
      }
    },

    reset: () => {
      set({ ...initialInterviewState });
      try {
        deps.storage?.removeItem(INTERVIEW_STORAGE_KEY);
      } catch {
        // nothing to clean up
      }
    },

    clearError: () => set({ error: null }),

    hydrate: () => {
      const kept = readKept();
      if (kept) set({ ...initialInterviewState, ...kept, panelOpen: true });
    },
  };
});

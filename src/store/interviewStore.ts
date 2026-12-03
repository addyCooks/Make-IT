import { create } from "zustand";
import { describeDiagram } from "@/lib/ai/diagramText";
import { DURATIONS, cleanTopic } from "@/lib/ai/prompts";
import type { InterviewScore } from "@/lib/ai/score";
import type { InterviewContext } from "@/lib/ai/types";
import { isScore, requestQuestion, requestScore } from "@/lib/interview/api";
import { minutesLeft } from "@/lib/interview/time";
import {
  InterviewsError,
  createInterviewsApi,
  friendlyInterviewMessage,
  type InterviewToSave,
} from "@/lib/interviews/api";
import { getSupabase } from "@/lib/supabase/client";
import { useAuthStore } from "./authStore";
import { currentBoardText } from "./boardText";
import { useSceneStore } from "./sceneStore";

export type InterviewStatus = "idle" | "running" | "scoring" | "finished";

/** Where saving a finished interview to the account stands. */
export type SaveStatus = "idle" | "saving" | "saved" | "not_signed_in" | "failed";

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
  saveStatus: SaveStatus;
  /** The id of the saved copy in the account, once it is saved. */
  savedId: string | null;
  saveError: string | null;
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
  /** Saves the finished interview to the account (this happens by itself when somebody is signed in). */
  saveNow: () => Promise<void>;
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
  saveStatus: "idle",
  savedId: null,
  saveError: null,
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
  /** The login token to send with a request (null when nobody is signed in). */
  getToken: () => Promise<string | null>;
  /** Is somebody signed in (so a finished interview can be saved)? */
  isSignedIn: () => boolean;
  /** The board on screen as a .makeit file's text, to keep a copy with the interview; null for none. */
  boardScene: () => string | null;
  /** Saves a finished interview in the account and gives back its id. */
  save: (interview: InterviewToSave) => Promise<string>;
}

function browserStorage(): KeyValueStore | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // blocked storage: the interview still works, it just is not kept over a reload
  }
}

/** The login token. Right after a page loads the login may still be loading, so it waits (at most 3 s) for that. */
async function waitForToken(): Promise<string | null> {
  if (useAuthStore.getState().status === "loading") {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        unsubscribe();
        resolve();
      }, 3_000);
      const unsubscribe = useAuthStore.subscribe((state) => {
        if (state.status === "loading") return;
        clearTimeout(timer);
        unsubscribe();
        resolve();
      });
    });
  }
  return useAuthStore.getState().accessToken;
}

const defaultDeps = (): Deps => ({
  fetch: (...args) => fetch(...args),
  now: () => Date.now(),
  describeBoard: () => describeDiagram(useSceneStore.getState().elements),
  storage: browserStorage(),
  getToken: waitForToken,
  isSignedIn: () => useAuthStore.getState().user !== null,
  boardScene: () => {
    try {
      return currentBoardText();
    } catch {
      return null;
    }
  },
  save: async (interview) => {
    const client = getSupabase();
    if (!client) {
      throw new InterviewsError(
        "failed",
        "Accounts are not set up, so interviews can not be saved.",
      );
    }
    return createInterviewsApi(client, () => useAuthStore.getState().user?.id ?? null).save(
      interview,
    );
  },
});

let deps: Deps = defaultDeps();

/** The board as it was when the interview ended (kept for saving; it can be large, so it is not in the state). */
let finishedScene: string | null = null;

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
    const { savedId } = state;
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
        savedId,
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
      savedId: typeof kept.savedId === "string" ? kept.savedId : null,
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
      const result = await requestQuestion(context(), deps.fetch, await deps.getToken());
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
      const result = await requestScore(request, deps.fetch, await deps.getToken());
      if (get().status !== "scoring") return; // put away meanwhile
      if (result.ok) {
        finishedScene = deps.boardScene();
        set({
          status: "finished",
          score: result.score,
          endedAt: deps.now(),
          boardText: request.diagramText,
          saveStatus: "idle",
          savedId: null,
          saveError: null,
        });
        persist(get());
        void get().saveNow();
      } else {
        set({ status: "running", error: result.error.message });
      }
    },

    saveNow: async () => {
      const now = get();
      if (now.status !== "finished" || !now.score) return;
      if (now.saveStatus === "saving" || now.saveStatus === "saved") return;
      if (!deps.isSignedIn()) {
        set({ saveStatus: "not_signed_in", saveError: null });
        return;
      }
      const endedAt = now.endedAt ?? deps.now();
      set({ saveStatus: "saving", saveError: null });
      const stillThis = () => get().status === "finished" && get().endedAt === now.endedAt;
      try {
        const id = await deps.save({
          topic: now.topic,
          minutes: now.totalMinutes,
          startedAt: now.startedAt,
          endedAt,
          score: now.score,
          chat: now.chat,
          boardText: now.boardText,
          scene: finishedScene ?? deps.boardScene(),
        });
        if (!stillThis()) return; // put away meanwhile
        set({ saveStatus: "saved", savedId: id });
        persist(get());
      } catch (error) {
        if (!stillThis()) return;
        set({ saveStatus: "failed", saveError: friendlyInterviewMessage(error) });
      }
    },

    reset: () => {
      finishedScene = null;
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
      if (kept) {
        set({
          ...initialInterviewState,
          ...kept,
          saveStatus: kept.savedId ? "saved" : "idle",
          // An interview that is still going comes back in front of you. A finished one is only kept so that its score can
          // be looked at again (the toolbar button opens it): it must not jump out on every visit to the board.
          panelOpen: kept.status !== "finished",
        });
      }
    },
  };
});

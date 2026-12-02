import type { SupabaseClient } from "@supabase/supabase-js";
import { CRITERIA, type InterviewScore } from "@/lib/ai/score";

export type InterviewsErrorCode = "not_signed_in" | "not_found" | "failed";

/** A problem with saved interviews, in a form the screens can show. */
export class InterviewsError extends Error {
  constructor(
    readonly code: InterviewsErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "InterviewsError";
  }
}

/** A sentence for the screens. */
export function friendlyInterviewMessage(error: unknown): string {
  if (error instanceof InterviewsError) {
    if (error.code === "not_signed_in") return "Please sign in to save and see your interviews.";
    if (error.code === "not_found") return "That interview could not be found.";
  }
  return "Something went wrong. Please try again.";
}

/** One line of the interview chat, as it is kept. */
export interface SavedChatLine {
  id: string;
  role: "interviewer" | "candidate";
  text: string;
  at: number;
}

/** A finished interview, ready to be saved. Times are milliseconds on the clock. */
export interface InterviewToSave {
  topic: string;
  minutes: number;
  startedAt: number;
  endedAt: number;
  score: InterviewScore;
  chat: readonly SavedChatLine[];
  /** The board as the AI saw it. */
  boardText: string;
  /** The board as a .makeit file's text, so it can be opened again; null to keep none. */
  scene: string | null;
}

/** One line of the list of past interviews. */
export interface SavedInterviewSummary {
  id: string;
  topic: string;
  minutes: number;
  overall: number;
  startedAt: string;
  endedAt: string;
  createdAt: string;
}

export interface SavedInterview extends SavedInterviewSummary {
  score: InterviewScore;
  chat: SavedChatLine[];
  boardText: string;
  scene: string | null;
}

// what the database accepts (see supabase/migrations/0002_interviews.sql)
const MAX_BOARD_TEXT = 20_000;
const MAX_SCENE = 1_000_000;

const SUMMARY_COLUMNS = "id, topic, minutes, overall, started_at, ended_at, created_at";

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };

function fromDatabase(error: { message: string; code?: string }): InterviewsError {
  if (error.code === "PGRST116") return new InterviewsError("not_found", error.message);
  if (error.code === "28000") return new InterviewsError("not_signed_in", error.message);
  return new InterviewsError("failed", error.message);
}

const rows = (result: Result): Row[] => {
  if (result.error) throw fromDatabase(result.error);
  return Array.isArray(result.data) ? (result.data as Row[]) : [];
};

function toSummary(row: Row): SavedInterviewSummary {
  return {
    id: String(row.id),
    topic: String(row.topic),
    minutes: Number(row.minutes),
    overall: Number(row.overall),
    startedAt: String(row.started_at),
    endedAt: String(row.ended_at),
    createdAt: String(row.created_at),
  };
}

function toScore(row: Row): InterviewScore | null {
  const result = row.result as Record<string, unknown> | null;
  const scores = result?.scores as Record<string, unknown> | undefined;
  const strings = (list: unknown): list is string[] =>
    Array.isArray(list) && list.every((item) => typeof item === "string");
  if (
    !result ||
    !scores ||
    !CRITERIA.every((criterion) => typeof scores[criterion] === "number") ||
    !strings(result.strengths) ||
    !strings(result.improvements)
  ) {
    return null;
  }
  return {
    scores: Object.fromEntries(
      CRITERIA.map((c) => [c, scores[c] as number]),
    ) as InterviewScore["scores"],
    overall: Number(row.overall),
    strengths: result.strengths,
    improvements: result.improvements,
    summary: typeof result.summary === "string" ? result.summary : "",
  };
}

/**
 * Saved practice interviews, on top of Supabase. Every call goes through the database's row level security, so
 * a refusal comes from the database and not from this code. `getUserId` says who is signed in (or null).
 */
export function createInterviewsApi(client: SupabaseClient, getUserId: () => string | null) {
  const me = (): string => {
    const id = getUserId();
    if (!id) throw new InterviewsError("not_signed_in", "Not signed in");
    return id;
  };

  return {
    /** Saves a finished interview and gives back its id. */
    async save(interview: InterviewToSave): Promise<string> {
      const userId = me();
      const { score } = interview;
      const result = await client
        .from("interviews")
        .insert({
          user_id: userId,
          topic: interview.topic,
          minutes: interview.minutes,
          started_at: new Date(interview.startedAt).toISOString(),
          ended_at: new Date(interview.endedAt).toISOString(),
          overall: score.overall,
          result: {
            scores: score.scores,
            strengths: score.strengths,
            improvements: score.improvements,
            summary: score.summary,
          },
          chat: interview.chat.map(({ id, role, text, at }) => ({ id, role, text, at })),
          board_text: interview.boardText.slice(0, MAX_BOARD_TEXT),
          // a board too big for the database is left out: the interview itself is still kept
          scene:
            interview.scene !== null && interview.scene.length <= MAX_SCENE
              ? interview.scene
              : null,
        })
        .select("id")
        .single();
      if (result.error) throw fromDatabase(result.error);
      const id = (result.data as Row | null)?.id;
      if (typeof id !== "string")
        throw new InterviewsError("failed", "The interview was not saved");
      return id;
    },

    /** The person's interviews, newest first (without the chat and the board). */
    async list(): Promise<SavedInterviewSummary[]> {
      me();
      return rows(
        await client
          .from("interviews")
          .select(SUMMARY_COLUMNS)
          .order("created_at", { ascending: false }),
      ).map(toSummary);
    },

    /** One interview with everything in it. */
    async get(id: string): Promise<SavedInterview> {
      me();
      const result = await client.from("interviews").select("*").eq("id", id).single();
      if (result.error) throw fromDatabase(result.error);
      const row = result.data as Row | null;
      const score = row ? toScore(row) : null;
      if (!row || !score || !Array.isArray(row.chat)) {
        throw new InterviewsError("failed", "The saved interview could not be read");
      }
      return {
        ...toSummary(row),
        score,
        chat: row.chat as SavedChatLine[],
        boardText: typeof row.board_text === "string" ? row.board_text : "",
        scene: typeof row.scene === "string" ? row.scene : null,
      };
    },

    /** Deletes one. Nothing deleted means it was not theirs, or was already gone. */
    async remove(id: string): Promise<void> {
      me();
      const deleted = rows(await client.from("interviews").delete().eq("id", id).select("id"));
      if (deleted.length === 0) throw new InterviewsError("not_found", "Nothing was deleted");
    },
  };
}

export type InterviewsApi = ReturnType<typeof createInterviewsApi>;

import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { InterviewScore } from "@/lib/ai/score";
import {
  InterviewsError,
  createInterviewsApi,
  friendlyInterviewMessage,
  type InterviewToSave,
} from "./api";

interface Query {
  table: string;
  op: "select" | "insert" | "delete";
  columns?: string;
  values?: Record<string, unknown>;
  filters: { column: string; value: unknown }[];
  order?: { column: string; ascending: boolean };
}
type Answer = { data?: unknown; error?: { message: string; code?: string } | null };

/** A pretend Supabase: it records what was asked and answers with what the test says. */
function fakeSupabase(answer: (query: Query) => Answer) {
  const queries: Query[] = [];
  const run = (query: Query) => {
    queries.push(query);
    const result = answer(query);
    return Promise.resolve({ data: result.data ?? null, error: result.error ?? null });
  };
  const builder = (table: string) => {
    const query: Query = { table, op: "select", filters: [] };
    const chain = {
      select(columns?: string) {
        if (columns) query.columns = columns;
        return chain;
      },
      insert(values: Record<string, unknown>) {
        query.op = "insert";
        query.values = values;
        return chain;
      },
      delete() {
        query.op = "delete";
        return chain;
      },
      eq(column: string, value: unknown) {
        query.filters.push({ column, value });
        return chain;
      },
      order(column: string, options?: { ascending?: boolean }) {
        query.order = { column, ascending: options?.ascending ?? true };
        return chain;
      },
      single: () => run(query),
      then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
        run(query).then(resolve, reject),
    };
    return chain;
  };
  return { client: { from: builder } as unknown as SupabaseClient, queries };
}

const ME = "me-0000";

const SCORE: InterviewScore = {
  scores: { scalability: 6, reliability: 5, dataDesign: 7, communication: 8 },
  overall: 6.5,
  strengths: ["a", "b", "c"],
  improvements: ["x", "y", "z"],
  summary: "Fine.",
};

const TO_SAVE: InterviewToSave = {
  topic: "Design WhatsApp",
  minutes: 45,
  startedAt: Date.parse("2026-11-28T10:00:00Z"),
  endedAt: Date.parse("2026-11-28T10:40:00Z"),
  score: SCORE,
  chat: [{ id: "1-0", role: "interviewer", text: "Why?", at: 5 }],
  boardText: "Board summary: 1 component.",
  scene: '{"type":"rea"}',
};

const ROW = {
  id: "i-1",
  topic: "Design WhatsApp",
  minutes: 45,
  overall: 6.5,
  started_at: "2026-11-28T10:00:00+00:00",
  ended_at: "2026-11-28T10:40:00+00:00",
  created_at: "2026-11-28T10:41:00+00:00",
  result: {
    scores: SCORE.scores,
    strengths: SCORE.strengths,
    improvements: SCORE.improvements,
    summary: SCORE.summary,
  },
  chat: [{ id: "1-0", role: "interviewer", text: "Why?", at: 5 }],
  board_text: "Board summary: 1 component.",
  scene: '{"type":"rea"}',
};

describe("save", () => {
  it("writes the interview for the signed-in person and gives back its id", async () => {
    const { client, queries } = fakeSupabase(() => ({ data: { id: "i-1" } }));
    const id = await createInterviewsApi(client, () => ME).save(TO_SAVE);
    expect(id).toBe("i-1");
    expect(queries[0]).toMatchObject({ table: "interviews", op: "insert" });
    expect(queries[0].values).toEqual({
      user_id: ME,
      topic: "Design WhatsApp",
      minutes: 45,
      started_at: "2026-11-28T10:00:00.000Z",
      ended_at: "2026-11-28T10:40:00.000Z",
      overall: 6.5,
      result: {
        scores: SCORE.scores,
        strengths: SCORE.strengths,
        improvements: SCORE.improvements,
        summary: "Fine.",
      },
      chat: [{ id: "1-0", role: "interviewer", text: "Why?", at: 5 }],
      board_text: "Board summary: 1 component.",
      scene: '{"type":"rea"}',
    });
  });

  it("needs somebody to be signed in", async () => {
    const { client, queries } = fakeSupabase(() => ({}));
    await expect(createInterviewsApi(client, () => null).save(TO_SAVE)).rejects.toMatchObject({
      code: "not_signed_in",
    });
    expect(queries).toHaveLength(0);
  });

  it("leaves out a copy of the board that is too big for the database, and cuts a long description", async () => {
    const { client, queries } = fakeSupabase(() => ({ data: { id: "i-1" } }));
    await createInterviewsApi(client, () => ME).save({
      ...TO_SAVE,
      scene: "x".repeat(1_000_001),
      boardText: "y".repeat(25_000),
    });
    expect(queries[0].values?.scene).toBeNull();
    expect((queries[0].values?.board_text as string).length).toBe(20_000);
  });

  it("explains a refusal by the database", async () => {
    const { client } = fakeSupabase(() => ({
      error: { message: "violates row-level security", code: "42501" },
    }));
    await expect(createInterviewsApi(client, () => ME).save(TO_SAVE)).rejects.toMatchObject({
      code: "failed",
    });
  });
});

describe("list", () => {
  it("lists the person's interviews, newest first, without the heavy parts", async () => {
    const { client, queries } = fakeSupabase(() => ({ data: [ROW] }));
    const list = await createInterviewsApi(client, () => ME).list();
    expect(queries[0].columns).toBe(
      "id, topic, minutes, overall, started_at, ended_at, created_at",
    );
    expect(queries[0].order).toEqual({ column: "created_at", ascending: false });
    expect(list).toEqual([
      {
        id: "i-1",
        topic: "Design WhatsApp",
        minutes: 45,
        overall: 6.5,
        startedAt: "2026-11-28T10:00:00+00:00",
        endedAt: "2026-11-28T10:40:00+00:00",
        createdAt: "2026-11-28T10:41:00+00:00",
      },
    ]);
  });

  it("reads a score that arrives as text", async () => {
    const { client } = fakeSupabase(() => ({ data: [{ ...ROW, overall: "7.5" }] }));
    expect((await createInterviewsApi(client, () => ME).list())[0].overall).toBe(7.5);
  });

  it("needs somebody to be signed in", async () => {
    const { client } = fakeSupabase(() => ({ data: [] }));
    await expect(createInterviewsApi(client, () => null).list()).rejects.toMatchObject({
      code: "not_signed_in",
    });
  });
});

describe("get", () => {
  it("gives back everything about one interview, with the score put back together", async () => {
    const { client, queries } = fakeSupabase(() => ({ data: ROW }));
    const interview = await createInterviewsApi(client, () => ME).get("i-1");
    expect(queries[0].filters).toEqual([{ column: "id", value: "i-1" }]);
    expect(interview.score).toEqual(SCORE);
    expect(interview.chat).toEqual(ROW.chat);
    expect(interview.boardText).toBe("Board summary: 1 component.");
    expect(interview.scene).toBe('{"type":"rea"}');
    expect(interview.topic).toBe("Design WhatsApp");
  });

  it("says when there is no such interview", async () => {
    const { client } = fakeSupabase(() => ({ error: { message: "no rows", code: "PGRST116" } }));
    await expect(createInterviewsApi(client, () => ME).get("nope")).rejects.toMatchObject({
      code: "not_found",
    });
  });

  it("does not trust a row that is not shaped like an interview", async () => {
    const { client } = fakeSupabase(() => ({ data: { ...ROW, result: { scores: "high" } } }));
    await expect(createInterviewsApi(client, () => ME).get("i-1")).rejects.toMatchObject({
      code: "failed",
    });
  });
});

describe("remove", () => {
  it("deletes one interview", async () => {
    const { client, queries } = fakeSupabase(() => ({ data: [{ id: "i-1" }] }));
    await createInterviewsApi(client, () => ME).remove("i-1");
    expect(queries[0]).toMatchObject({
      table: "interviews",
      op: "delete",
      filters: [{ column: "id", value: "i-1" }],
    });
  });

  it("says so when nothing was deleted (not yours, or already gone)", async () => {
    const { client } = fakeSupabase(() => ({ data: [] }));
    await expect(createInterviewsApi(client, () => ME).remove("i-9")).rejects.toMatchObject({
      code: "not_found",
    });
  });
});

describe("friendlyInterviewMessage", () => {
  it("has a sentence for each problem", () => {
    expect(friendlyInterviewMessage(new InterviewsError("not_signed_in", "x"))).toContain(
      "sign in",
    );
    expect(friendlyInterviewMessage(new InterviewsError("not_found", "x"))).toContain(
      "could not be found",
    );
    expect(friendlyInterviewMessage(new InterviewsError("failed", "x"))).toContain("wrong");
    expect(friendlyInterviewMessage(new Error("boom"))).toContain("wrong");
  });
});

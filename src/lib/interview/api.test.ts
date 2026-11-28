import { describe, expect, it } from "vitest";
import type { InterviewContext } from "@/lib/ai/types";
import { requestQuestion, requestScore } from "./api";

const CONTEXT: InterviewContext = {
  topic: "Design WhatsApp",
  totalMinutes: 45,
  minutesLeft: 30,
  diagramText: "The board is empty.",
  chat: [],
};

function fakeFetch(response: Response | Error) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (response instanceof Error) throw response;
    return response.clone();
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("requestQuestion", () => {
  it("posts the interview to the question route and returns the question", async () => {
    const { fetchImpl, calls } = fakeFetch(json({ question: "What are the requirements?" }));
    const result = await requestQuestion(CONTEXT, fetchImpl);
    expect(result).toEqual({ ok: true, question: "What are the requirements?" });
    expect(calls[0].url).toBe("/api/interview/question");
    expect(calls[0].init.method).toBe("POST");
    expect((calls[0].init.headers as Record<string, string>)["Content-Type"]).toBe(
      "application/json",
    );
    expect(JSON.parse(String(calls[0].init.body))).toEqual(CONTEXT);
  });

  it("returns the server's message when it refuses, with the wait", async () => {
    const { fetchImpl } = fakeFetch(
      json({ error: { code: "rate_limited", message: "Too many.", retryAfterSeconds: 20 } }, 429),
    );
    expect(await requestQuestion(CONTEXT, fetchImpl)).toEqual({
      ok: false,
      error: { code: "rate_limited", message: "Too many.", retryAfterSeconds: 20 },
    });
  });

  it("says the AI is not set up when the server says so", async () => {
    const { fetchImpl } = fakeFetch(
      json({ error: { code: "not_configured", message: "Add the key." } }, 503),
    );
    const result = await requestQuestion(CONTEXT, fetchImpl);
    expect(result).toMatchObject({
      ok: false,
      error: { code: "not_configured", message: "Add the key." },
    });
  });

  it("explains when the server cannot be reached", async () => {
    const { fetchImpl } = fakeFetch(new TypeError("Failed to fetch"));
    const result = await requestQuestion(CONTEXT, fetchImpl);
    expect(result).toMatchObject({ ok: false, error: { code: "network" } });
    if (!result.ok) expect(result.error.message).toContain("reach");
  });

  it("explains an answer that is not what the server sends", async () => {
    for (const response of [
      new Response("<html>", { status: 500 }),
      json({ nothing: true }),
      json({ question: 5 }),
    ]) {
      const { fetchImpl } = fakeFetch(response);
      const result = await requestQuestion(CONTEXT, fetchImpl);
      expect(result).toMatchObject({ ok: false, error: { code: "bad_response" } });
    }
  });
});

describe("the login token", () => {
  it("is sent with the question and with the score request, so the server knows who is asking", async () => {
    const { fetchImpl, calls } = fakeFetch(json({ question: "q" }));
    await requestQuestion(CONTEXT, fetchImpl, "login-token");
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe(
      "Bearer login-token",
    );

    const score = fakeFetch(json({ error: { code: "x", message: "y" } }, 400));
    await requestScore(CONTEXT, score.fetchImpl, "login-token");
    expect((score.calls[0].init.headers as Record<string, string>).Authorization).toBe(
      "Bearer login-token",
    );
  });

  it("is left out when nobody is signed in", async () => {
    const { fetchImpl, calls } = fakeFetch(json({ question: "q" }));
    await requestQuestion(CONTEXT, fetchImpl, null);
    await requestQuestion(CONTEXT, fetchImpl);
    for (const call of calls) {
      expect(Object.keys(call.init.headers as Record<string, string>)).not.toContain(
        "Authorization",
      );
    }
  });
});

describe("requestScore", () => {
  const SCORE = {
    scores: { scalability: 6, reliability: 5, dataDesign: 7, communication: 8 },
    overall: 6.5,
    strengths: ["a"],
    improvements: ["b"],
    summary: "ok",
  };

  it("posts to the score route and returns the score", async () => {
    const { fetchImpl, calls } = fakeFetch(json({ score: SCORE }));
    expect(await requestScore(CONTEXT, fetchImpl)).toEqual({ ok: true, score: SCORE });
    expect(calls[0].url).toBe("/api/interview/score");
  });

  it("does not accept a score that is not shaped like one", async () => {
    const { fetchImpl } = fakeFetch(json({ score: { overall: "high" } }));
    expect(await requestScore(CONTEXT, fetchImpl)).toMatchObject({
      ok: false,
      error: { code: "bad_response" },
    });
  });

  it("returns the server's message when it refuses", async () => {
    const { fetchImpl } = fakeFetch(
      json({ error: { code: "bad_answer", message: "Could not read it." } }, 502),
    );
    expect(await requestScore(CONTEXT, fetchImpl)).toEqual({
      ok: false,
      error: { code: "bad_answer", message: "Could not read it." },
    });
  });
});

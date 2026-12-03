import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { InterviewScore } from "@/lib/ai/score";
import type { InterviewToSave } from "@/lib/interviews/api";
import {
  INTERVIEW_STORAGE_KEY,
  configureInterview,
  initialInterviewState,
  resetInterviewDeps,
  useInterviewStore,
} from "./interviewStore";

const SCORE: InterviewScore = {
  scores: { scalability: 6, reliability: 5, dataDesign: 7, communication: 8 },
  overall: 6.5,
  strengths: ["a", "b", "c"],
  improvements: ["x", "y", "z"],
  summary: "Fine.",
};

interface Sent {
  url: string;
  authorization: string | null;
  body: {
    topic: string;
    totalMinutes: number;
    minutesLeft: number;
    diagramText: string;
    chat: { role: string; text: string }[];
  };
}

/** Pretend server, clock, board and storage. */
function setup() {
  const sent: Sent[] = [];
  const answers: Response[] = [];
  const clock = { now: 1_000_000 };
  const board = { text: "The board is empty." };
  const files = new Map<string, string>();
  const saved: InterviewToSave[] = [];
  const account = { signedIn: true, failWith: null as string | null };
  configureInterview({
    getToken: async () => (account.signedIn ? "login-token" : null),
    isSignedIn: () => account.signedIn,
    boardScene: () => '{"scene":"text"}',
    save: async (interview) => {
      saved.push(interview);
      if (account.failWith) throw new Error(account.failWith);
      return `saved-${saved.length}`;
    },
    fetch: (async (url: string, init: RequestInit) => {
      const headers = init.headers as Record<string, string>;
      sent.push({
        url,
        authorization: headers.Authorization ?? null,
        body: JSON.parse(String(init.body)),
      });
      const next = answers.shift();
      if (!next) throw new Error("no answer prepared");
      return next;
    }) as unknown as typeof fetch,
    now: () => clock.now,
    describeBoard: () => board.text,
    storage: {
      getItem: (key) => files.get(key) ?? null,
      setItem: (key, value) => void files.set(key, value),
      removeItem: (key) => void files.delete(key),
    },
  });
  const say = (body: unknown, status = 200) =>
    answers.push(
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
    );
  return { sent, say, clock, board, files, saved, account };
}

const state = () => useInterviewStore.getState();

beforeEach(() => {
  useInterviewStore.setState(initialInterviewState);
});
afterEach(() => {
  resetInterviewDeps();
});

describe("start", () => {
  it("starts the clock and opens the panel", () => {
    const { clock } = setup();
    expect(state().start("Design WhatsApp", 45)).toEqual({ ok: true });
    expect(state()).toMatchObject({
      status: "running",
      topic: "Design WhatsApp",
      totalMinutes: 45,
      startedAt: clock.now,
      endsAt: clock.now + 45 * 60_000,
      panelOpen: true,
      chat: [],
      score: null,
      error: null,
    });
  });

  it("takes a topic that was typed, cleaned", () => {
    setup();
    state().start("  Design   a   chat  ", 30);
    expect(state().topic).toBe("Design a chat");
  });

  it("refuses a topic that is too short, and a length that is not one of the choices", () => {
    setup();
    expect(state().start("ab", 30)).toMatchObject({ ok: false });
    expect(state().start("Design Uber", 50)).toMatchObject({ ok: false });
    expect(state().status).toBe("idle");
  });

  it("does not start a second interview while one is running", () => {
    setup();
    state().start("Design Uber", 30);
    const again = state().start("Design WhatsApp", 45);
    expect(again).toMatchObject({ ok: false });
    expect(state().topic).toBe("Design Uber");
  });

  it("can start another one after the last is finished or put away", () => {
    setup();
    state().start("Design Uber", 30);
    state().reset();
    expect(state().start("Design WhatsApp", 45)).toEqual({ ok: true });
  });
});

describe("ask", () => {
  it("sends the topic, the time left, the board and the chat, and adds the question to the chat", async () => {
    const { sent, say, clock, board } = setup();
    state().start("Design WhatsApp", 45);
    clock.now += 15 * 60_000;
    board.text = "Board summary: 1 component, 0 connections.";
    say({ question: "What are the requirements?" });
    await state().ask();
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe("/api/interview/question");
    expect(sent[0].body).toEqual({
      topic: "Design WhatsApp",
      totalMinutes: 45,
      minutesLeft: 30,
      diagramText: "Board summary: 1 component, 0 connections.",
      chat: [],
    });
    expect(state().chat).toHaveLength(1);
    expect(state().chat[0]).toMatchObject({
      role: "interviewer",
      text: "What are the requirements?",
      at: clock.now,
    });
    expect(state().asking).toBe(false);
    expect(state().error).toBeNull();
  });

  it("shows that it is waiting, and ignores a second press meanwhile", async () => {
    const { sent, say } = setup();
    state().start("Design Uber", 30);
    say({ question: "q1" });
    const first = state().ask();
    expect(state().asking).toBe(true);
    await state().ask(); // ignored
    await first;
    expect(sent).toHaveLength(1);
  });

  it("sends the replies and the earlier questions with the next request", async () => {
    const { sent, say } = setup();
    state().start("Design Uber", 30);
    say({ question: "How do you find nearby drivers?" });
    await state().ask();
    state().reply("  With a geohash index.  ");
    say({ question: "What if the index is slow?" });
    await state().ask();
    expect(sent[1].body.chat).toEqual([
      { role: "interviewer", text: "How do you find nearby drivers?" },
      { role: "candidate", text: "With a geohash index." },
    ]);
    expect(state().chat.map((c) => c.role)).toEqual(["interviewer", "candidate", "interviewer"]);
  });

  it("keeps the reason when it fails, and the chat as it was", async () => {
    const { say } = setup();
    state().start("Design Uber", 30);
    say(
      { error: { code: "rate_limited", message: "Too many questions.", retryAfterSeconds: 30 } },
      429,
    );
    await state().ask();
    expect(state().error).toBe("Too many questions.");
    expect(state().chat).toEqual([]);
    expect(state().asking).toBe(false);
    state().clearError();
    expect(state().error).toBeNull();
  });

  it("explains that the AI is not set up", async () => {
    const { say } = setup();
    state().start("Design Uber", 30);
    say({ error: { code: "not_configured", message: "Add GROQ_API_KEY to .env.local." } }, 503);
    await state().ask();
    expect(state().error).toBe("Add GROQ_API_KEY to .env.local.");
  });

  it("does nothing when there is no interview running", async () => {
    const { sent } = setup();
    await state().ask();
    expect(sent).toHaveLength(0);
  });

  it("still works after time is up (time left is 0)", async () => {
    const { sent, say, clock } = setup();
    state().start("Design Uber", 30);
    clock.now += 40 * 60_000;
    say({ question: "One last thing?" });
    await state().ask();
    expect(sent[0].body.minutesLeft).toBe(0);
  });

  it("cuts a very long board description to what the server accepts", async () => {
    const { sent, say, board } = setup();
    state().start("Design Uber", 30);
    board.text = "x".repeat(30_000);
    say({ question: "q" });
    await state().ask();
    expect(sent[0].body.diagramText.length).toBeLessThanOrEqual(19_500);
  });
});

describe("the login token", () => {
  it("goes to the server with a question and with the score request", async () => {
    const { sent, say } = setup();
    state().start("Design Uber", 30);
    say({ question: "q" });
    await state().ask();
    say({ score: SCORE });
    await state().finish();
    expect(sent.map((s) => s.authorization)).toEqual(["Bearer login-token", "Bearer login-token"]);
  });

  it("is not sent when nobody is signed in", async () => {
    const { sent, say, account } = setup();
    account.signedIn = false;
    state().start("Design Uber", 30);
    say({ question: "q" });
    await state().ask();
    expect(sent[0].authorization).toBeNull();
  });

  it("explains that a sign-in is needed, and leaves the chat as it was", async () => {
    const { say } = setup();
    state().start("Design Uber", 30);
    say(
      { error: { code: "sign_in_required", message: "Sign in to use the AI interviewer." } },
      401,
    );
    await state().ask();
    expect(state().error).toBe("Sign in to use the AI interviewer.");
    expect(state().chat).toEqual([]);
  });
});

describe("reply", () => {
  it("adds the candidate's words, trimmed", () => {
    const { clock } = setup();
    state().start("Design Uber", 30);
    state().reply("  hello  ");
    expect(state().chat).toHaveLength(1);
    expect(state().chat[0]).toMatchObject({ role: "candidate", text: "hello", at: clock.now });
  });

  it("ignores an empty reply, cuts a very long one, and needs a running interview", () => {
    setup();
    state().reply("nobody is listening");
    expect(state().chat).toEqual([]);
    state().start("Design Uber", 30);
    state().reply("   ");
    expect(state().chat).toEqual([]);
    state().reply("w".repeat(5000));
    expect(state().chat[0].text.length).toBeLessThanOrEqual(1500);
  });

  it("gives every line its own id", () => {
    setup();
    state().start("Design Uber", 30);
    state().reply("one");
    state().reply("two");
    const ids = state().chat.map((c) => c.id);
    expect(new Set(ids).size).toBe(2);
  });
});

describe("finish", () => {
  it("asks for the score with the whole chat and keeps it", async () => {
    const { sent, say, clock, board } = setup();
    state().start("Design WhatsApp", 45);
    state().reply("I will use WebSockets.");
    clock.now += 20 * 60_000;
    board.text = "Board summary: 2 components, 1 connection.";
    say({ score: SCORE });
    const done = state().finish();
    expect(state().status).toBe("scoring");
    await done;
    expect(sent[0].url).toBe("/api/interview/score");
    expect(sent[0].body).toMatchObject({
      minutesLeft: 25,
      diagramText: "Board summary: 2 components, 1 connection.",
      chat: [{ role: "candidate", text: "I will use WebSockets." }],
    });
    expect(state()).toMatchObject({
      status: "finished",
      score: SCORE,
      endedAt: clock.now,
      boardText: "Board summary: 2 components, 1 connection.",
      error: null,
    });
  });

  it("goes back to running, with the reason, when the score can not be had, so it can be tried again", async () => {
    const { say } = setup();
    state().start("Design Uber", 30);
    say({ error: { code: "bad_answer", message: "Could not read it." } }, 502);
    await state().finish();
    expect(state()).toMatchObject({
      status: "running",
      error: "Could not read it.",
      score: null,
      endedAt: null,
    });
    say({ score: SCORE });
    await state().finish();
    expect(state().status).toBe("finished");
    expect(state().error).toBeNull();
  });

  it("does nothing when there is no interview to finish, or one is already being scored", async () => {
    const { sent, say } = setup();
    await state().finish();
    expect(sent).toHaveLength(0);
    state().start("Design Uber", 30);
    say({ score: SCORE });
    const first = state().finish();
    await state().finish(); // ignored
    await first;
    expect(sent).toHaveLength(1);
  });

  it("does not take questions or replies once it is finished", async () => {
    const { sent, say } = setup();
    state().start("Design Uber", 30);
    say({ score: SCORE });
    await state().finish();
    await state().ask();
    state().reply("too late");
    expect(sent).toHaveLength(1);
    expect(state().chat).toEqual([]);
  });
});

describe("reset", () => {
  it("puts everything away and closes the panel", async () => {
    const { say, files } = setup();
    state().start("Design Uber", 30);
    say({ score: SCORE });
    await state().finish();
    state().reset();
    expect(state()).toMatchObject({
      status: "idle",
      chat: [],
      score: null,
      panelOpen: false,
      topic: "",
    });
    expect(files.has(INTERVIEW_STORAGE_KEY)).toBe(false);
  });
});

describe("the panel", () => {
  it("opens and closes without touching the interview", () => {
    setup();
    state().start("Design Uber", 30);
    state().setPanelOpen(false);
    expect(state().panelOpen).toBe(false);
    expect(state().status).toBe("running");
    state().setPanelOpen(true);
    expect(state().panelOpen).toBe(true);
  });
});

describe("keeping the interview over a reload", () => {
  it("keeps what is happening as it happens", async () => {
    const { say, files } = setup();
    state().start("Design WhatsApp", 45);
    state().reply("hello");
    say({ question: "q" });
    await state().ask();
    const saved = JSON.parse(files.get(INTERVIEW_STORAGE_KEY)!);
    expect(saved).toMatchObject({ status: "running", topic: "Design WhatsApp", totalMinutes: 45 });
    expect(saved.chat.map((c: { text: string }) => c.text)).toEqual(["hello", "q"]);
  });

  it("brings back a finished interview with its score, but with the panel closed", async () => {
    const { say, files } = setup();
    state().start("Design WhatsApp", 45);
    state().reply("hello");
    say({ score: SCORE });
    await state().finish();
    const endsAt = state().endsAt;
    const raw = files.get(INTERVIEW_STORAGE_KEY)!;

    useInterviewStore.setState(initialInterviewState);
    files.set(INTERVIEW_STORAGE_KEY, raw);
    state().hydrate();
    // it is still there (the toolbar button opens it), but it does not jump in front of the board on every load
    expect(state()).toMatchObject({
      status: "finished",
      topic: "Design WhatsApp",
      endsAt,
      score: SCORE,
      panelOpen: false,
    });
    expect(state().chat.map((c) => c.text)).toEqual(["hello"]);
    state().setPanelOpen(true);
    expect(state().panelOpen).toBe(true);
  });

  it("brings back an interview that is still running, with the panel open, and the same end time", () => {
    const { files } = setup();
    state().start("Design WhatsApp", 45);
    state().reply("hello");
    const endsAt = state().endsAt;
    const raw = files.get(INTERVIEW_STORAGE_KEY)!;

    useInterviewStore.setState(initialInterviewState);
    files.set(INTERVIEW_STORAGE_KEY, raw);
    state().hydrate();
    expect(state()).toMatchObject({
      status: "running",
      topic: "Design WhatsApp",
      endsAt,
      panelOpen: true,
    });
    expect(state().chat.map((c) => c.text)).toEqual(["hello"]);
  });

  it("brings back a score that was being asked for as an interview that is still running", () => {
    const { files } = setup();
    state().start("Design Uber", 30);
    const mid = JSON.parse(files.get(INTERVIEW_STORAGE_KEY)!);
    files.set(INTERVIEW_STORAGE_KEY, JSON.stringify({ ...mid, status: "scoring" }));
    useInterviewStore.setState(initialInterviewState);
    state().hydrate();
    expect(state().status).toBe("running");
  });

  it("ignores what it can not read", () => {
    const { files } = setup();
    for (const junk of [
      "not json",
      "[]",
      "{}",
      JSON.stringify({ v: 1, status: "running" }),
      JSON.stringify({ v: 9 }),
    ]) {
      files.set(INTERVIEW_STORAGE_KEY, junk);
      state().hydrate();
      expect(state().status).toBe("idle");
    }
  });

  it("does not need storage to work", async () => {
    const { say } = setup();
    configureInterview({ storage: null });
    state().start("Design Uber", 30);
    say({ question: "q" });
    await state().ask();
    expect(state().chat).toHaveLength(1);
    state().hydrate();
  });
});

describe("saving a finished interview to the account", () => {
  async function finished() {
    const kit = setup();
    state().start("Design WhatsApp", 45);
    state().reply("I will use WebSockets.");
    kit.clock.now += 20 * 60_000;
    kit.board.text = "Board summary: 2 components, 1 connection.";
    kit.say({ score: SCORE });
    await state().finish();
    return kit;
  }
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  it("saves it as soon as the score is in, when somebody is signed in", async () => {
    const { saved, clock } = await finished();
    await settle();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      topic: "Design WhatsApp",
      minutes: 45,
      endedAt: clock.now,
      score: SCORE,
      boardText: "Board summary: 2 components, 1 connection.",
      scene: '{"scene":"text"}',
    });
    expect(saved[0].chat.map((c) => c.text)).toEqual(["I will use WebSockets."]);
    expect(state()).toMatchObject({ saveStatus: "saved", savedId: "saved-1", saveError: null });
  });

  it("says so, and does not try, when nobody is signed in; saving later works", async () => {
    const kit = setup();
    kit.account.signedIn = false;
    state().start("Design Uber", 30);
    kit.say({ score: SCORE });
    await state().finish();
    await settle();
    expect(kit.saved).toHaveLength(0);
    expect(state().saveStatus).toBe("not_signed_in");

    kit.account.signedIn = true;
    await state().saveNow();
    expect(kit.saved).toHaveLength(1);
    expect(state().saveStatus).toBe("saved");
  });

  it("keeps the reason when saving fails, and can be tried again", async () => {
    const kit = setup();
    kit.account.failWith = "The database said no.";
    state().start("Design Uber", 30);
    kit.say({ score: SCORE });
    await state().finish();
    await settle();
    expect(state().saveStatus).toBe("failed");
    expect(state().saveError).toBeTruthy();
    expect(state().status).toBe("finished"); // the score is still there

    kit.account.failWith = null;
    await state().saveNow();
    expect(state()).toMatchObject({ saveStatus: "saved", saveError: null });
    expect(kit.saved).toHaveLength(2);
  });

  it("does not save the same interview twice", async () => {
    const kit = await finished();
    await settle();
    await state().saveNow();
    await state().saveNow();
    expect(kit.saved).toHaveLength(1);
  });

  it("has nothing to save before the interview is finished", async () => {
    const kit = setup();
    state().start("Design Uber", 30);
    await state().saveNow();
    expect(kit.saved).toHaveLength(0);
    expect(state().saveStatus).toBe("idle");
  });

  it("forgets it was saved when the interview is put away, and remembers it over a reload", async () => {
    const kit = await finished();
    await settle();
    const raw = kit.files.get(INTERVIEW_STORAGE_KEY)!;
    expect(JSON.parse(raw).savedId).toBe("saved-1");

    useInterviewStore.setState(initialInterviewState);
    kit.files.set(INTERVIEW_STORAGE_KEY, raw);
    state().hydrate();
    expect(state()).toMatchObject({ saveStatus: "saved", savedId: "saved-1" });

    state().reset();
    expect(state()).toMatchObject({ saveStatus: "idle", savedId: null });
  });

  it("does not leave a half-way state behind when the interview is put away while saving", async () => {
    const kit = setup();
    state().start("Design Uber", 30);
    kit.say({ score: SCORE });
    await state().finish();
    state().reset();
    await settle();
    expect(state()).toMatchObject({ status: "idle", saveStatus: "idle", savedId: null });
  });
});

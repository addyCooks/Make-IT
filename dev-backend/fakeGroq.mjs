// A pretend Groq for the end-to-end tests (and for trying the interview without a key). It answers the same
// request the app sends to Groq's chat completions, with answers made from what is in the request, so a test can
// see that the board, the chat and the time really reached the AI. It is NOT an AI and not for real use.
//
// Tricks for tests (put them in the topic): "[rate-limit]" answers like Groq's free limit; "[bad-json]" makes the
// first evaluation unreadable and the second one fine (what the app does after an unreadable answer).

export const FAKE_GROQ_KEY = "fake-groq-key";

const requests = [];

function contentOf(body) {
  const messages = Array.isArray(body?.messages) ? body.messages : [];
  return {
    messages,
    system: messages.find((m) => m.role === "system")?.content ?? "",
    user: [...messages].reverse().find((m) => m.role === "user")?.content ?? "",
  };
}

/** The component names written in the board description inside the request. */
function componentsIn(text) {
  return [...text.matchAll(/^- (.+) \((?:rectangle|diamond|ellipse|text)\)$/gm)].map((m) => m[1]);
}

function question(user) {
  const topic = /^Topic: (.+)$/m.exec(user)?.[1] ?? "this design";
  const names = componentsIn(user);
  const asked = (user.match(/^Interviewer: /gm) ?? []).length;
  if (names.length === 0) return `What are the requirements for ${topic}? (question ${asked + 1})`;
  return `What happens if ${names[asked % names.length]} fails? (question ${asked + 1})`;
}

function evaluation(user) {
  const names = componentsIn(user);
  const replies = (user.match(/^Candidate: /gm) ?? []).length;
  const clamp = (n) => Math.max(0, Math.min(10, n));
  return JSON.stringify({
    scores: {
      scalability: clamp(names.length + 2),
      reliability: 5,
      data_design: 6,
      communication: clamp(replies * 2 + 4),
    },
    strengths: [
      `Named the ${names[0] ?? "main"} component clearly.`,
      "Kept the diagram easy to follow.",
      "Answered the questions that were asked.",
    ],
    improvements: [
      "Say how the system handles a failing database.",
      "Explain how it scales when users double.",
      "Label every arrow with what flows through it.",
    ],
    summary: "A reasonable start with room to go deeper.",
  });
}

/** Returns true when the request was for the pretend Groq (and has been answered). */
export function handleFakeGroq(req, res, url, body, send) {
  if (url.pathname === "/__test/groq" && req.method === "GET") {
    send(res, 200, requests);
    return true;
  }
  if (url.pathname !== "/openai/v1/chat/completions" || req.method !== "POST") return false;

  const authorized = (req.headers.authorization ?? "") === `Bearer ${FAKE_GROQ_KEY}`;
  const { messages, system, user } = contentOf(body);
  const scoring = system.includes("Answer with ONLY a JSON object");
  requests.push({
    authorized,
    model: body?.model ?? null,
    json: body?.response_format?.type === "json_object",
    messages: messages.length,
    scoring,
  });
  if (requests.length > 200) requests.shift();

  if (!authorized) {
    send(res, 401, { error: { message: "Invalid API Key" } });
    return true;
  }
  if (user.includes("[rate-limit]")) {
    res.writeHead(429, { "content-type": "application/json", "retry-after": "7" });
    res.end(JSON.stringify({ error: { message: "Rate limit reached (pretend)" } }));
    return true;
  }
  const repair = messages.some((m) => m.role === "assistant");
  const content =
    scoring && user.includes("[bad-json]") && !repair
      ? "I think they did fine overall."
      : scoring
        ? evaluation(user)
        : question(user);
  send(res, 200, { choices: [{ message: { role: "assistant", content }, finish_reason: "stop" }] });
  return true;
}

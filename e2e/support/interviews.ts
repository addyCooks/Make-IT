import { FAKE_SUPABASE, type TestUser } from "./accounts";

/**
 * Puts a finished practice interview straight into the pretend Supabase for this person, the way the board does when
 * somebody ends an interview, so a test about the interviews page does not have to play a whole interview first.
 */
export async function seedInterview(
  user: TestUser,
  options: { topic?: string; minutes?: number; overall?: number } = {},
): Promise<string> {
  const topic = options.topic ?? "Design Uber";
  const started = Date.now() - 30 * 60_000;
  const response = await fetch(`${FAKE_SUPABASE}/rest/v1/interviews`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: "fake-anon-key",
      Authorization: `Bearer ${user.token}`,
      Prefer: "return=representation",
    },
    body: JSON.stringify({
      user_id: user.id,
      topic,
      minutes: options.minutes ?? 30,
      started_at: new Date(started).toISOString(),
      ended_at: new Date(started + 25 * 60_000).toISOString(),
      overall: options.overall ?? 7,
      result: {
        scores: { scalability: 6, reliability: 7, dataDesign: 8, communication: 7 },
        strengths: ["Clear boxes and labels."],
        improvements: ["Say what happens when the server fails."],
        summary: "A solid start.",
      },
      chat: [
        { id: "a", role: "interviewer", text: "What are the requirements?", at: started },
        { id: "b", role: "candidate", text: "Riders ask for a car.", at: started + 1000 },
      ],
      board_text: "Rider App -> Matching service",
      scene: null,
    }),
  });
  if (!response.ok) throw new Error(`could not save a test interview: ${response.status}`);
  const rows = (await response.json()) as Array<{ id: string }>;
  return rows[0].id;
}

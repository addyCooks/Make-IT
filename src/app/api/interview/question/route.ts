import { handleQuestion } from "@/lib/ai/handlers";
import { SIGN_IN_REQUIRED, interviewDeps, requiresSignIn, whoIsAsking } from "@/lib/ai/server";

/** A request is a few thousand characters of text; this is far more than needed. */
const MAX_BODY_BYTES = 120_000;

/** The interviewer's next question. The AI key stays on the server: the browser only ever sees the question. */
export async function POST(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) {
    return Response.json(
      { error: { code: "bad_request", message: "The request is too big." } },
      { status: 413 },
    );
  }
  const who = await whoIsAsking(request);
  if (requiresSignIn() && !who.signedIn) {
    return Response.json(SIGN_IN_REQUIRED.body, { status: SIGN_IN_REQUIRED.status });
  }
  const input: unknown = await request.json().catch(() => null);
  const result = await handleQuestion(input, who.key, interviewDeps());
  return Response.json(result.body, { status: result.status, headers: result.headers });
}

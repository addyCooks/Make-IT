import { handleScore } from "@/lib/ai/handlers";
import { interviewDeps, visitorKey } from "@/lib/ai/server";

/** A request is a few thousand characters of text; this is far more than needed. */
const MAX_BODY_BYTES = 120_000;

/** The final evaluation of an interview. The AI key stays on the server. */
export async function POST(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) {
    return Response.json(
      { error: { code: "bad_request", message: "The request is too big." } },
      { status: 413 },
    );
  }
  const input: unknown = await request.json().catch(() => null);
  const result = await handleScore(input, visitorKey(request), interviewDeps());
  return Response.json(result.body, { status: result.status, headers: result.headers });
}

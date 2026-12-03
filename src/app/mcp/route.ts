import { handleMcpRequest } from "@/mcp/hosted/endpoint";
import { getEndpointDeps, notSetUp } from "@/mcp/hosted/wiring";

// The Make IT connector: the address a person adds to Claude (or a coding agent). See docs/mcp.md.

async function serve(request: Request): Promise<Response> {
  const wiring = getEndpointDeps();
  return wiring.ok ? handleMcpRequest(request, wiring.deps) : notSetUp(wiring.missing);
}

// every method goes to the same place: it asks for the sign-in first, then answers only POST
export const POST = serve;
export const GET = serve;
export const DELETE = serve;
export const PUT = serve;

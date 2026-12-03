import { metadataFor } from "@/mcp/hosted/wiring";

// The same document at the plain address, which a client tries when it does not find the one with the path.
export const GET = (request: Request) => metadataFor(request);

import { metadataFor } from "@/mcp/hosted/wiring";

// Tells a client which sign-in service to use for the connector at /mcp (RFC 9728, the form with the path added).
export const GET = (request: Request) => metadataFor(request);

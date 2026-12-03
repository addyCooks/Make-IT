import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";

describe("the server build of the website", () => {
  it("loads Yjs and its helpers from node_modules instead of bundling them, so the connector and the pages share one copy", () => {
    // Bundling gave the MCP routes a second copy of Yjs ("Yjs was already imported. This breaks constructor checks"):
    // a document made by one copy is not recognised by the other, which would break opening a board from the connector.
    const external = nextConfig.serverExternalPackages ?? [];
    for (const name of ["yjs", "y-websocket", "y-protocols", "lib0"]) {
      expect(external, name).toContain(name);
    }
  });
});

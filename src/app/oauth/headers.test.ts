import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";

async function headersFor(source: string) {
  const rules = (await nextConfig.headers?.()) ?? [];
  const rule = rules.find((candidate) => candidate.source === source);
  return new Map((rule?.headers ?? []).map((header) => [header.key.toLowerCase(), header.value]));
}

describe("the consent page", () => {
  it("can not be shown inside another website (a page that asks 'Allow?' must not be a trap)", async () => {
    const headers = await headersFor("/oauth/consent");
    expect(headers.get("content-security-policy")).toMatch(/frame-ancestors 'none'/);
    expect(headers.get("x-frame-options")).toBe("DENY");
  });

  it("is never kept by a cache, and does not tell other websites its address (it holds a request id)", async () => {
    const headers = await headersFor("/oauth/consent");
    expect(headers.get("cache-control")).toMatch(/no-store/);
    expect(headers.get("referrer-policy")).toBe("no-referrer");
  });
});

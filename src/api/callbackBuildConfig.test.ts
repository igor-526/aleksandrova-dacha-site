import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

describe("callback build configuration", () => {
  it("passes the independent callback URL to both Docker stages and Compose", () => {
    const dockerfile = read("Dockerfile");
    expect(dockerfile.match(/^ARG NEXT_PUBLIC_CALLBACK_API_BASE_URL$/gm)).toHaveLength(2);
    expect(dockerfile.match(/^ENV NEXT_PUBLIC_CALLBACK_API_BASE_URL=\$NEXT_PUBLIC_CALLBACK_API_BASE_URL$/gm)).toHaveLength(2);
    expect(dockerfile.indexOf("ARG NEXT_PUBLIC_CALLBACK_API_BASE_URL")).toBeLessThan(dockerfile.indexOf("RUN npm run build"));
    const compose = read("docker-compose.yaml");
    expect(compose).toContain("NEXT_PUBLIC_CALLBACK_API_BASE_URL: ${NEXT_PUBLIC_CALLBACK_API_BASE_URL:-}");
    expect(compose).toContain("- NEXT_PUBLIC_CALLBACK_API_BASE_URL=${NEXT_PUBLIC_CALLBACK_API_BASE_URL:-}");
    expect(read(".env.example")).toContain("NEXT_PUBLIC_CALLBACK_API_BASE_URL=\n");
    expect(read("next.config.ts")).not.toMatch(/rewrites|SITE_API_PROXY_TARGET/);
  });
});

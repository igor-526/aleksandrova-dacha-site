import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { resolveCallbackApiBaseUrl } from "./client";
import { normalizeCallbackApiBaseUrl } from "./callbackApiBaseUrl.mjs";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

const { load } = createRequire(import.meta.url)("js-yaml");
const guard = new URL("../../scripts/validate-callback-build-env.mjs", import.meta.url);

describe("callback build configuration", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("validates both GitHub jobs before expensive work and preserves existing secrets", () => {
    // Parse real YAML, including literal build-args and GitHub expression strings.
    const workflow = load(read(".github/workflows/check_and_deploy.yml"));
    for (const job of [workflow.jobs.test, workflow.jobs.build_deploy]) {
      const index = job.steps.findIndex((step: { run?: string }) => step.run === "node scripts/validate-callback-build-env.mjs");
      expect(index).toBe(1); // immediately after checkout
      expect(job.steps[index].env.NEXT_PUBLIC_CALLBACK_API_BASE_URL).toBe("${{ vars.NEXT_PUBLIC_CALLBACK_API_BASE_URL }}");
    }
    const build = workflow.jobs.build_deploy.steps.find((step: { uses?: string }) => step.uses === "docker/build-push-action@v6");
    expect(build.with["build-args"]).toContain("NEXT_PUBLIC_CALLBACK_API_BASE_URL=${{ vars.NEXT_PUBLIC_CALLBACK_API_BASE_URL }}");
    expect(build.with["build-args"]).toContain("NEXT_PUBLIC_API_BASE_URL=${{ secrets.NEXT_PUBLIC_API_BASE_URL }}");
    expect(build.with["build-args"]).toContain("NEXT_PUBLIC_EQUESTRIAN_SERVICE_KEY=${{ secrets.EQUESTRIAN_SERVICE_KEY }}");
    expect(build.with["build-args"]).not.toMatch(/CALLBACK_(PEER|NOTIFY)_SERVICE_KEY/);
    const nativeBuild = workflow.jobs.test.steps.find((step: { run?: string }) => step.run === "npm run build");
    expect(nativeBuild.env.NEXT_PUBLIC_CALLBACK_API_BASE_URL).toBe("${{ vars.NEXT_PUBLIC_CALLBACK_API_BASE_URL }}");
  });

  it("runs the shared guard before Docker dependencies and compilation", () => {
    const dockerfile = read("Dockerfile");
    const guardIndex = dockerfile.indexOf("RUN node scripts/validate-callback-build-env.mjs");
    expect(guardIndex).toBeGreaterThan(dockerfile.indexOf("ENV NEXT_PUBLIC_CALLBACK_API_BASE_URL="));
    expect(guardIndex).toBeLessThan(dockerfile.indexOf("RUN npm ci"));
    expect(guardIndex).toBeLessThan(dockerfile.indexOf("RUN npm run build"));
    expect(dockerfile).toContain("COPY src/api/callbackApiBaseUrl.mjs ./src/api/callbackApiBaseUrl.mjs");
    expect(dockerfile).toContain("COPY scripts/validate-callback-build-env.mjs ./scripts/validate-callback-build-env.mjs");
  });

  it.each([undefined, "", "   ", "/api", "not-a-url", "ftp://callback.example.test/api",
    "https://user:password@callback.example.test/api", "https://@callback.example.test/api",
    "https://callback.example.test/api?", "https://callback.example.test/api#",
    "https://callback.example.test/api?x=1", "https://callback.example.test/api#part",
  ])("rejects invalid production configuration case %# without leaking its value", (value) => {
    vi.stubEnv("NEXT_PUBLIC_CALLBACK_API_BASE_URL", value);
    expect(resolveCallbackApiBaseUrl()).toBeNull();
    expect(normalizeCallbackApiBaseUrl(value)).toBeNull();
    const result = spawnSync(process.execPath, [guard.pathname], {
      env: value === undefined ? {} : { NEXT_PUBLIC_CALLBACK_API_BASE_URL: value },
      encoding: "utf8",
    });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toBe("NEXT_PUBLIC_CALLBACK_API_BASE_URL must be an absolute HTTP(S) URL without userinfo, query or fragment; configure the GitHub Actions variable before building.\n");
  });

  it.each([
    ["https://callback.example.test", "https://callback.example.test/api"],
    ["https://callback.example.test/base/api///", "https://callback.example.test/base/api"],
    [" http://localhost:8091/prefix/ ", "http://localhost:8091/prefix/api"],
  ])("accepts valid configuration case %# using the same normalization", (value, expected) => {
    vi.stubEnv("NEXT_PUBLIC_CALLBACK_API_BASE_URL", value);
    expect(resolveCallbackApiBaseUrl()).toBe(expected);
    expect(normalizeCallbackApiBaseUrl(value)).toBe(expected);
    const result = spawnSync(process.execPath, [guard.pathname], {
      env: { NEXT_PUBLIC_CALLBACK_API_BASE_URL: value }, encoding: "utf8",
    });
    expect(result.status).toBe(0);
    expect(result.stdout + result.stderr).toBe("");
  });
  it("passes the GitHub public callback variable to the production Docker build", () => {
    expect(read(".github/workflows/check_and_deploy.yml")).toContain(
      "NEXT_PUBLIC_CALLBACK_API_BASE_URL=${{ vars.NEXT_PUBLIC_CALLBACK_API_BASE_URL }}",
    );
  });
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

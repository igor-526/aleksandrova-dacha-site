import { afterEach, describe, expect, it, vi } from "vitest";

import apiFetch, {
  buildHeaders,
  resolveCallbackApiBaseUrl,
  resolveApiBaseUrl,
  resolveEquestrianServiceKey,
} from "./client";

const originalEnv = process.env;

afterEach(() => {
  process.env = { ...originalEnv };
  vi.unstubAllGlobals();
});

describe("resolveApiBaseUrl", () => {
  it("keeps the configured production API host intact", () => {
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_API_BASE_URL: "https://api.eqcms.ru/api",
    };

    expect(resolveApiBaseUrl()).toBe("https://api.eqcms.ru/api");
  });

  it("adds the OpenAPI /api prefix when only the host is configured", () => {
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_API_BASE_URL: "https://api.eqcms.ru",
    };

    expect(resolveApiBaseUrl()).toBe("https://api.eqcms.ru/api");
  });

  it("removes trailing slashes from the configured API URL", () => {
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_API_BASE_URL: "https://api.eqcms.ru/api///",
    };

    expect(resolveApiBaseUrl()).toBe("https://api.eqcms.ru/api");
  });

  it("keeps Public Read on the absolute backend origin", () => {
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_API_BASE_URL: "https://backend.example.test/api",
    };

    expect(`${resolveApiBaseUrl()}/site_settings`).toBe(
      "https://backend.example.test/api/site_settings",
    );
  });
});

describe("resolveEquestrianServiceKey", () => {
  it("uses the explicit public selector in browser-compatible code", () => {
    process.env = {
      ...originalEnv,
      EQUESTRIAN_SERVICE_KEY: "ignored-server-only-key",
      NEXT_PUBLIC_EQUESTRIAN_SERVICE_KEY: " site-ad ",
    };

    expect(resolveEquestrianServiceKey()).toBe("site-ad");
  });

  it("does not hide missing public configuration behind a fallback", () => {
    process.env = {
      ...originalEnv,
      EQUESTRIAN_SERVICE_KEY: "default-equestrian",
      NEXT_PUBLIC_EQUESTRIAN_SERVICE_KEY: "",
    };

    expect(resolveEquestrianServiceKey()).toBe("");
  });
});

describe("buildHeaders", () => {
  it("adds X-Equestrian-Service-Key for GET requests", () => {
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_EQUESTRIAN_SERVICE_KEY: "default-equestrian",
    };

    expect(buildHeaders().get("X-Equestrian-Service-Key")).toBe(
      "default-equestrian"
    );
  });

  it("does not add X-Equestrian-Service-Key for write requests", () => {
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_EQUESTRIAN_SERVICE_KEY: "default-equestrian",
    };

    expect(
      buildHeaders({ method: "POST" }).has("X-Equestrian-Service-Key")
    ).toBe(false);
  });
});

// UT-SITE-01: callback configuration must never inherit the Public Read destination.
describe("resolveCallbackApiBaseUrl", () => {
  it.each([undefined, "", "/api", "//rf.example.test/api", "rf.example.test", "ftp://rf.example.test", "https://user:pass@rf.example.test", "https://rf.example.test?key=x", "https://rf.example.test/#x", "not a URL"])("rejects invalid configuration %s", (value) => {
    process.env = { ...originalEnv, NEXT_PUBLIC_API_BASE_URL: "https://cms.example.test/api" };
    if (value === undefined) delete process.env.NEXT_PUBLIC_CALLBACK_API_BASE_URL;
    else process.env.NEXT_PUBLIC_CALLBACK_API_BASE_URL = value;
    expect(resolveCallbackApiBaseUrl()).toBeNull();
  });

  it.each([
    ["https://rf.example.test", "https://rf.example.test/api"],
    [" https://rf.example.test/api/// ", "https://rf.example.test/api"],
    ["http://localhost:8091/api", "http://localhost:8091/api"],
  ])("normalizes the explicit callback URL", (value, expected) => {
    process.env.NEXT_PUBLIC_CALLBACK_API_BASE_URL = value;
    expect(resolveCallbackApiBaseUrl()).toBe(expected);
  });

  it("keeps server-side Public GET URL, selector and fresh cache unchanged", async () => {
    process.env = { ...originalEnv, NEXT_PUBLIC_API_BASE_URL: "https://cms.example.test/api", NEXT_PUBLIC_CALLBACK_API_BASE_URL: "https://rf.example.test/api", NEXT_PUBLIC_EQUESTRIAN_SERVICE_KEY: "site-ad" };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, text: async () => "{}" });
    vi.stubGlobal("fetch", fetchMock);
    await apiFetch("/site_settings");
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("https://cms.example.test/api/site_settings");
    expect(options.cache).toBe("no-store");
    expect(new Headers(options.headers).get("X-Equestrian-Service-Key")).toBe("site-ad");
  });
});

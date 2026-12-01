import { afterEach, describe, expect, it, vi } from "vitest";

import { CALLBACK_TIMEOUT_MS, callBackRequestCreate } from "./callBackRequest";

const originalEnv = process.env;

afterEach(() => {
  process.env = { ...originalEnv };
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("callBackRequestCreate", () => {
  it("uses the public callback boundary, selector and compatible body", async () => {
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_API_BASE_URL: "https://cms.example.test/api",
      NEXT_PUBLIC_CALLBACK_API_BASE_URL: "https://rf.example.test/api",
      NEXT_PUBLIC_EQUESTRIAN_SERVICE_KEY: "site-ad",
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      statusText: "Created",
      text: async () => "{}",
    });
    vi.stubGlobal("fetch", fetchMock);

    await callBackRequestCreate({
      name: "Анна",
      phone: "+7 999 123-45-67",
      comment: "Перезвоните вечером",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(options.headers);

    expect(url).toBe("https://rf.example.test/api/callback_requests");
    expect(options.method).toBe("POST");
    expect(JSON.parse(String(options.body))).toEqual({
      name: "Анна",
      phone: "+7 999 123-45-67",
      comment: "Перезвоните вечером",
    });
    expect(String(options.body)).not.toContain("notes");
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(headers.get("X-Equestrian-Service-Key")).toBe("site-ad");
    expect(headers.has("Authorization")).toBe(false);
    expect(headers.has("Cookie")).toBe(false);
    expect(options.credentials).toBe("omit");
    expect(options.cache).toBe("no-store");
    expect(options.redirect).toBe("error");
  });

  it("omits the selector when public browser configuration is missing", async () => {
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_API_BASE_URL: "https://cms.example.test/api",
      NEXT_PUBLIC_CALLBACK_API_BASE_URL: "https://rf.example.test/api",
      NEXT_PUBLIC_EQUESTRIAN_SERVICE_KEY: "",
      EQUESTRIAN_SERVICE_KEY: "must-not-leak",
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      json: async () => ({ detail: "Missing selector" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await callBackRequestCreate({ name: "Анна", phone: "+79991234567" });

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(new Headers(options.headers).has("X-Equestrian-Service-Key")).toBe(false);
  });

  it("preserves the backend status code for consumer error UX", async () => {
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_API_BASE_URL: "https://cms.example.test/api",
      NEXT_PUBLIC_CALLBACK_API_BASE_URL: "https://rf.example.test/api",
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        statusText: "Unauthorized",
        json: async () => ({ detail: "Invalid selector" }),
      }),
    );

    await expect(
      callBackRequestCreate({ name: "Анна", phone: "+79991234567" }),
    ).resolves.toEqual({
      status: "error",
      statusCode: 401,
      data: { detail: "Invalid selector" },
    });
  });

  it("preserves a CORS-readable validation response", async () => {
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_API_BASE_URL: "https://cms.example.test/api",
      NEXT_PUBLIC_CALLBACK_API_BASE_URL: "https://rf.example.test/api",
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 422,
        statusText: "Unprocessable Entity",
        json: async () => ({ detail: "Invalid phone" }),
      }),
    );

    await expect(
      callBackRequestCreate({ name: "Анна", phone: "invalid" }),
    ).resolves.toEqual({
      status: "error",
      statusCode: 422,
      data: { detail: "Invalid phone" },
    });
  });

  it("preserves a network failure for generic consumer error UX", async () => {
    process.env = {
      ...originalEnv,
      NEXT_PUBLIC_API_BASE_URL: "https://cms.example.test/api",
      NEXT_PUBLIC_CALLBACK_API_BASE_URL: "https://rf.example.test/api",
    };
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    await expect(
      callBackRequestCreate({ name: "Анна", phone: "+79991234567" }),
    ).resolves.toEqual({
      status: "error",
      data: { detail: "Network error or invalid JSON" },
    });
  });
});

// UT-SITE-01: hostile caller options cannot move contacts or smuggle credentials.
it.each([
  { Authorization: "Bearer synthetic", Cookie: "session=synthetic" },
  new Headers({ Authorization: "Bearer synthetic", "X-Service-Key": "private" }),
  [["Cookie", "session=synthetic"], ["X-Equestrian-Service-Key", "override"]],
] as HeadersInit[])("strips caller headers and credentials", async (headers) => {
  process.env = { ...originalEnv, NEXT_PUBLIC_CALLBACK_API_BASE_URL: "https://rf.example.test/api", NEXT_PUBLIC_EQUESTRIAN_SERVICE_KEY: "site-ad" };
  const fetchMock = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", fetchMock);
  await callBackRequestCreate({ name: "Synthetic", phone: "synthetic" }, { headers, credentials: "include", cache: "force-cache", method: "GET", redirect: "follow" });
  const [url, options] = fetchMock.mock.calls[0];
  expect(url).toBe("https://rf.example.test/api/callback_requests");
  expect(Object.fromEntries(new Headers(options.headers))).toEqual({ accept: "application/json", "content-type": "application/json", "x-equestrian-service-key": "site-ad" });
  expect(options).toMatchObject({ method: "POST", credentials: "omit", cache: "no-store", redirect: "error" });
});

it.each(["", "/api", "https://user:pass@rf.example.test/api"])("fails closed before fetch for configuration %s", async (value) => {
  process.env = { ...originalEnv, NEXT_PUBLIC_CALLBACK_API_BASE_URL: value, NEXT_PUBLIC_API_BASE_URL: "https://cms.example.test/api" };
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  expect((await callBackRequestCreate({ name: "Synthetic", phone: "synthetic" })).status).toBe("error");
  expect(fetchMock).not.toHaveBeenCalled();
});

it("aborts after the bounded timeout without fallback or retry", async () => {
  vi.useFakeTimers();
  process.env.NEXT_PUBLIC_CALLBACK_API_BASE_URL = "https://rf.example.test/api";
  const fetchMock = vi.fn((_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
  }));
  vi.stubGlobal("fetch", fetchMock);
  const result = callBackRequestCreate({ name: "Synthetic", phone: "synthetic" });
  await vi.advanceTimersByTimeAsync(CALLBACK_TIMEOUT_MS);
  expect((await result).status).toBe("error");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

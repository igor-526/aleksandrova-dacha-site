import { resolveCallbackApiBaseUrl, resolveEquestrianServiceKey } from "./client";
import { ApiResult } from "@/types";
import { CallBackRequestInDto } from "@/types/callBackRequest";

export const CALLBACK_TIMEOUT_MS = 10_000;

export const callBackRequestCreate = async (
  data: CallBackRequestInDto,
  options?: RequestInit,
): Promise<ApiResult<void>> => {
  const baseUrl = resolveCallbackApiBaseUrl();
  if (!baseUrl) {
    return { status: "error", data: { detail: "Callback API is not configured" } };
  }

  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, CALLBACK_TIMEOUT_MS);
  if (options?.signal?.aborted) abort();
  options?.signal?.addEventListener("abort", abort, { once: true });

  try {
    // Public Write exception. Never forward caller/CMS headers, cookies or redirects.
    const selector = resolveEquestrianServiceKey();
    const response = await fetch(`${baseUrl}/callback_requests`, {
      method: "POST",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/json",
        ...(selector ? { "X-Equestrian-Service-Key": selector } : {}),
      },
      body: JSON.stringify({ name: data.name, phone: data.phone, comment: data.comment }),
    });
    if (response.ok) return { status: "ok", data: undefined };
    const body = await response.json().catch(() => null);
    const detail = typeof body?.detail === "string" ? body.detail : "Request failed";
    return { status: "error", statusCode: response.status, data: { detail } };
  } catch {
    return { status: "error", data: { detail: "Network error or invalid JSON" } };
  } finally {
    clearTimeout(timer);
    options?.signal?.removeEventListener("abort", abort);
  }
};

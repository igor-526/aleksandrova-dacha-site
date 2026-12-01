import { normalizeCallbackApiBaseUrl } from "../src/api/callbackApiBaseUrl.mjs";

// Never print the input: malformed configuration could contain credentials.
if (!normalizeCallbackApiBaseUrl(process.env.NEXT_PUBLIC_CALLBACK_API_BASE_URL)) {
  console.error("NEXT_PUBLIC_CALLBACK_API_BASE_URL must be an absolute HTTP(S) URL without userinfo, query or fragment; configure the GitHub Actions variable before building.");
  process.exitCode = 1;
}

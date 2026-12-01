// Shared by the browser resolver and the dependency-free production build guard.
/** @param {string | undefined} rawValue @returns {string | null} */
export function normalizeCallbackApiBaseUrl(rawValue) {
  const value = (rawValue ?? "").trim();
  try {
    const url = new URL(value);
    if (
      !/^https?:\/\//i.test(value) ||
      !["http:", "https:"].includes(url.protocol) ||
      url.username || url.password ||
      value.split("/")[2]?.includes("@") ||
      value.includes("?") || value.includes("#")
    ) return null;
    const base = url.href.replace(/\/+$/, "");
    return base.endsWith("/api") ? base : `${base}/api`;
  } catch {
    return null;
  }
}

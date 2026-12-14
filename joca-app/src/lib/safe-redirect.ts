/** Only same-origin relative paths (blocks open redirects). */
export function safeRedirectPath(value: unknown): string | null {
  // A repeated ?redirect= arrives as an array.
  if (typeof value !== "string" || !value.startsWith("/")) return null;

  // Resolve it the way a browser will: "\" counts as "/", tabs and newlines are
  // dropped, and dot segments collapse, which can leave a leading "//".
  const base = "https://placeholder.invalid";
  if (!URL.canParse(value, base)) return null;
  const url = new URL(value, base);
  if (url.origin !== base || url.pathname.startsWith("//")) return null;

  return url.pathname + url.search + url.hash;
}

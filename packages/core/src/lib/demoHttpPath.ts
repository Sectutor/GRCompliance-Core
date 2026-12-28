/**
 * One path shape for every demo HTTP check. Express matches routes without
 * caring about case, so a raw originalUrl must not be used for a prefix.
 * Dot segments are not rewritten. A write that contains one is refused.
 */

const DOT_SEGMENT = /(^|\/)\.{1,2}(?=\/|$)/;
const ENCODED_DOT = /%2e/i;

export function normalizeHttpPath(httpPath: string | undefined): string {
  if (!httpPath) return "";
  let path = httpPath.split("?")[0] || "";
  for (let i = 0; i < 2; i++) {
    if (!path.includes("%")) break;
    try {
      const decoded = decodeURIComponent(path);
      if (decoded === path) break;
      path = decoded;
    } catch {
      break;
    }
  }
  path = path.replace(/\\/g, "/").replace(/\/{2,}/g, "/");
  if (!path.startsWith("/")) path = `/${path}`;
  path = path.toLowerCase();
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  return path;
}

/** True for a `.` or `..` segment, including `%2e` and `%2e%2e`. */
export function httpPathHasDotSegment(httpPath: string | undefined): boolean {
  if (!httpPath) return false;
  const raw = (httpPath.split("?")[0] || "").replace(/\\/g, "/");
  if (DOT_SEGMENT.test(raw) || ENCODED_DOT.test(raw)) return true;
  let path = raw;
  for (let i = 0; i < 2; i++) {
    if (!path.includes("%")) break;
    try {
      const decoded = decodeURIComponent(path);
      if (decoded === path) break;
      path = decoded;
    } catch {
      break;
    }
  }
  return DOT_SEGMENT.test(path) || ENCODED_DOT.test(path);
}

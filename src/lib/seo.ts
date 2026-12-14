export const SITE_NAME = "CreatorGear";

export const SITE_URL = (
  import.meta.env.VITE_SITE_URL || "https://admin.creatorgear.app"
).replace(/\/+$/, "");

export function buildCanonicalUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${normalizedPath === "/" ? "/" : normalizedPath}`;
}

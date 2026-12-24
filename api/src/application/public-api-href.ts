/** Build absolute path hrefs under the public API prefix (e.g. `/api`). */
export function apiHref(publicApiPrefix: string, path: string): string {
  const prefix = publicApiPrefix.endsWith("/")
    ? publicApiPrefix.slice(0, -1)
    : publicApiPrefix;
  if (path === "/" || path === "") {
    return `${prefix}/`;
  }
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${prefix}${suffix}`;
}
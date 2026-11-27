export const BASE_PATH = process.env.NODE_ENV === "production" ? "/atoms" : "";

export function withBasePath(path: string) {
  if (!BASE_PATH || !path.startsWith("/") || path.startsWith("//")) return path;
  if (path === BASE_PATH || path.startsWith(`${BASE_PATH}/`)) return path;
  return `${BASE_PATH}${path}`;
}

export function withoutBasePath(path: string) {
  if (!BASE_PATH) return path;
  const hashIndex = path.indexOf("#");
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : "";
  const withoutHash = hashIndex >= 0 ? path.slice(0, hashIndex) : path;
  const queryIndex = withoutHash.indexOf("?");
  const search = queryIndex >= 0 ? withoutHash.slice(queryIndex) : "";
  const pathname = queryIndex >= 0 ? withoutHash.slice(0, queryIndex) : withoutHash;

  let stripped = pathname;
  if (pathname === BASE_PATH) stripped = "/";
  else if (pathname.startsWith(`${BASE_PATH}/`)) stripped = pathname.slice(BASE_PATH.length);

  return `${stripped}${search}${hash}`;
}

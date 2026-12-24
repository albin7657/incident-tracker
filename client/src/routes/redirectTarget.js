const AUTH_PAGES = new Set(["/login", "/register"]);

// Where to go after logging in: the page that sent you to login, if it is a path
// inside this app; otherwise "/". Never an outside URL, never back to login/register.
export function redirectTarget(from) {
  if (!from || typeof from.pathname !== "string") return "/";

  const { pathname } = from;
  if (!pathname.startsWith("/") || pathname.startsWith("//") || pathname.startsWith("/\\")) return "/";
  if (AUTH_PAGES.has(pathname)) return "/";

  const search = typeof from.search === "string" ? from.search : "";
  const hash = typeof from.hash === "string" ? from.hash : "";
  return `${pathname}${search}${hash}`;
}

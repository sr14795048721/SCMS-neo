import { NextRequest, NextResponse } from "next/server";

/**
 * Dev-only proxy for the two sub-systems mounted under the SCMS shell.
 *
 * `next.config.mjs` rewrites cannot carry this: Next normalises the pathname
 * (drops the trailing slash) before matching, while Django and Vite both route
 * on trailing slashes, so a rewrite would bounce `/scms/course/manage/` back to
 * itself forever. Middleware keeps the path and restores the slash before
 * forwarding. Production never reaches Next for these prefixes (nginx serves
 * them directly), so this is a no-op there.
 */

const DEV_PROXY = process.env.SCMS_DEV_API_PROXY === "1";
const COURSE_ORIGIN = process.env.SCMS_DEV_COURSE_ORIGIN || "http://127.0.0.1:8000";
const MATERIAL_ORIGIN = process.env.SCMS_DEV_MATERIAL_ORIGIN || "http://127.0.0.1:5173";

const COURSE_PREFIX = "/scms/course";
const MATERIAL_PREFIX = "/scms/material";

/** Static assets keep their exact path; page routes get the trailing slash back. */
function restoreSlash(path: string): string {
  if (path === "" || path === "/") {
    return "/";
  }
  if (path.endsWith("/")) {
    return path;
  }
  const lastSegment = path.slice(path.lastIndexOf("/") + 1);
  return lastSegment.includes(".") ? path : `${path}/`;
}

export function middleware(request: NextRequest) {
  if (!DEV_PROXY) {
    return NextResponse.next();
  }

  // Depending on the Next.js version the pathname arrives with or without the
  // basePath, so normalise before routing.
  const rawPath = request.nextUrl.pathname;
  const pathname = rawPath.startsWith("/scms") ? rawPath : `/scms${rawPath}`;
  const { search } = request.nextUrl;
  const rawQueryIndex = request.url.indexOf("?");
  const rawQuery = rawQueryIndex === -1 ? "" : request.url.slice(rawQueryIndex);

  if (pathname === COURSE_PREFIX || pathname.startsWith(`${COURSE_PREFIX}/`)) {
    const rest = restoreSlash(pathname.slice(COURSE_PREFIX.length));
    return NextResponse.rewrite(new URL(`${rest}${search}`, COURSE_ORIGIN));
  }

  if (pathname === MATERIAL_PREFIX || pathname.startsWith(`${MATERIAL_PREFIX}/`)) {
    // Vite only needs the trailing slash on its root; deep links are handled by
    // the SPA fallback and module URLs such as /@vite/client must stay untouched.
    const rest = pathname.slice(MATERIAL_PREFIX.length) || "/";
    const normalized = rest.startsWith("/") ? rest : `/${rest}`;
    // Vite's `?vue&type=style` style-module convention breaks if the query is
    // re-serialised (bare keys gain an `=`), so take the raw query verbatim.
    return NextResponse.rewrite(`${MATERIAL_ORIGIN}${MATERIAL_PREFIX}${normalized}${rawQuery}`);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/scms/:path*", "/course/:path*", "/material/:path*"]
};

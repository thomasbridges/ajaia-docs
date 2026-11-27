import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic redirect only: if there's no session cookie at all, send page
 * requests to /login. It does NOT verify the cookie. Real authorization
 * happens in every page (`requireUser`) and route handler (`requireApiUser`),
 * and in the document service itself.
 */
export function proxy(request: NextRequest) {
  if (!request.cookies.has("ajaia_session")) {
    const url = new URL("/login", request.url);
    if (request.nextUrl.pathname !== "/") url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Everything except the login page, API routes, Next internals and static files.
  matcher: ["/((?!login|api|_next/static|_next/image|favicon.ico|.*\\.[\\w]+$).*)"],
};

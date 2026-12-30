import { createServerClient, type SetAllCookies } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authUnavailableHeader, sessionFailure } from "@/lib/identity/session-errors";
import { fetchSupabase } from "@/lib/supabase/fetch";
import { getAppOrigin, getAuthCookieOptions, getSupabaseConfig, isLoopback } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  const origin = getAppOrigin();
  const requestHost = request.headers.get("host")?.toLowerCase();
  const loopback = /^(localhost|127\.0\.0\.1|\[::1\])(?::(\d+))?$/.exec(requestHost ?? "");
  if (
    origin && isLoopback(origin.hostname) && loopback &&
    requestHost !== origin.host && (loopback[2] ?? "") === origin.port &&
    // Canonicalize document loads without redirecting Next Flight or API requests.
    request.headers.get("accept")?.includes("text/html") &&
    (request.method === "GET" || request.method === "HEAD")
  ) {
    const target = new URL(origin);
    target.pathname = request.nextUrl.pathname;
    target.search = request.nextUrl.search;
    return NextResponse.redirect(target, { headers: { "Cache-Control": "private, no-store" } });
  }

  request.headers.delete(authUnavailableHeader);
  const config = getSupabaseConfig();
  const changes = new Map<string, Parameters<SetAllCookies>[0][number]>();
  const responseHeaders = new Headers({ "Cache-Control": "private, no-store" });
  const hasAuthCookie = request.cookies
    .getAll()
    .some(({ name }) => name.startsWith("sb-") || name.startsWith("like-it-out-auth-"));

  if (config && hasAuthCookie) {
    const client = createServerClient(config.url, config.key, {
      global: { fetch: fetchSupabase },
      cookieOptions: getAuthCookieOptions(config.url),
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookies, headers) {
          for (const cookie of cookies) {
            request.cookies.set(cookie.name, cookie.value);
            changes.set(cookie.name, cookie);
          }
          for (const [name, value] of Object.entries(headers)) responseHeaders.set(name, value);
        },
      },
    });

    const { data: claimsData, error } = await client.auth.getClaims();
    if (error && sessionFailure(error) === "unavailable") {
      request.headers.set(authUnavailableHeader, "1");
    } else if (
      !error &&
      claimsData?.claims &&
      (request.method === "GET" || request.method === "HEAD") &&
      (request.nextUrl.pathname === "/" ||
        request.nextUrl.pathname === "/sign-in" ||
        request.nextUrl.pathname === "/sign-up")
    ) {
      const target = new URL("/dashboard", request.url);
      const redirectRes = NextResponse.redirect(target);
      responseHeaders.forEach((value, name) => redirectRes.headers.set(name, value));
      for (const { name, value, options } of changes.values()) redirectRes.cookies.set(name, value, options);
      return redirectRes;
    }
  }

  const response = NextResponse.next({ request });
  responseHeaders.forEach((value, name) => response.headers.set(name, value));
  for (const { name, value, options } of changes.values()) response.cookies.set(name, value, options);
  return response;
}

export const config = {
  matcher: ["/", "/privacy", "/data-deletion", "/dashboard/:path*", "/profile", "/listings", "/discover", "/videos", "/orders", "/wallet", "/report", "/moderation", "/api/v1/wallet/:path*", "/sign-in", "/sign-up", "/forgot-password", "/auth/invite", "/auth/callback", "/auth/reset-password", "/api/v1/me/:path*", "/api/v1/posts"],
};

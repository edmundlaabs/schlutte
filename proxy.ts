import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { loginRedirectTarget, safeNextPath } from "@/lib/auth/next-path";
import { inaktivHtml } from "@/lib/visitenkarten/inaktiv";
import { isBrandKey } from "@/lib/visitenkarten/brands";
import { istSlug } from "@/lib/visitenkarten/slug";

/**
 * Visitenkarte deaktiviert? Dann neutrale Seite im Brand mit Status 410 (eine Seite kann keinen 410 setzen).
 * Fragt nur die öffentliche Funktion visitenkarte_public ab (anon-Key, ohne Sitzung). Fehler → normal weiter.
 */
async function inaktiveKarte(slug: string): Promise<Response | null> {
  if (!istSlug(slug)) return null;
  try {
    const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/visitenkarte_public`, {
      method: "POST",
      headers: {
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        Authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_slug: slug }),
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!r.ok) return null;
    const k = (await r.json()) as { aktiv?: boolean; brand?: unknown } | null;
    if (!k || k.aktiv !== false || !isBrandKey(k.brand)) return null;
    return new Response(inaktivHtml(k.brand), {
      status: 410,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch {
    return null;
  }
}

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const path = request.nextUrl.pathname;

  // Öffentliche Protokollseite /p/<token> (Online-Link aus PDF/QR): ohne Anmeldung, Zugriff nur über den Token.
  // Kein Session-Zugriff (keine Cookies lesen/setzen); die Schutz-Header setzt next.config.ts.
  if (path.startsWith("/p/")) {
    return NextResponse.next();
  }

  // Öffentliche Visitenkarten /k/<slug> (QR-Code, NFC-Karte, Link): ohne Anmeldung, ohne Session-Zugriff.
  // Schutz-Header setzt next.config.ts. Deaktivierte Karte → 410 im Brand.
  if (path.startsWith("/k/")) {
    const teile = path.split("/");
    if (teile.length === 3 && request.method === "GET") {
      const antwort = await inaktiveKarte(decodeURIComponent(teile[2]));
      if (antwort) return antwort;
    }
    return NextResponse.next();
  }

  // Stündlicher Lauf der Gerda-Wochen-Mail (1.27.0): ohne Anmeldung, die Route prüft selbst CRON_SECRET.
  if (path === "/api/gerda/wochenmail") {
    return NextResponse.next();
  }

  // Skip static assets, brand images, fonts, and files with extensions
  if (
    path.startsWith("/_next") ||
    path.startsWith("/brand/") ||
    path.startsWith("/fonts/") ||
    path.includes(".")
  ) {
    return supabaseResponse;
  }

  // Retrieve authenticated user
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isLoginRoute = path === "/login";
  // Passwort-Recovery muss ohne Anmeldung erreichbar sein (Link aus der E-Mail),
  // ebenso die Einrichtungsseite /app (Ziel des QR-Codes).
  const isPublicRoute =
    isLoginRoute || path === "/passwort-vergessen" || path === "/passwort-neu" || path === "/app" || path === "/registrieren";

  // Redirects übernehmen die ggf. soeben erneuerten Session-Cookies.
  const redirectTo = (url: URL) => {
    const response = NextResponse.redirect(url);
    supabaseResponse.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
    return response;
  };

  if (!user && !isPublicRoute) {
    // Redirect unauthenticated user to login page
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    // Rücksprung nach dem Login (z. B. Home-Bildschirm-App /auslagen).
    // "/" bleibt ohne next → Startseite.
    const next = path === "/" ? null : safeNextPath(`${path}${request.nextUrl.search}`);
    if (next) loginUrl.searchParams.set("next", next);
    return redirectTo(loginUrl);
  }

  if (user && isLoginRoute) {
    // Redirect authenticated user away from login page (next bzw. /)
    const target = loginRedirectTarget(request.nextUrl.searchParams.get("next"));
    return redirectTo(new URL(target, request.url));
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};

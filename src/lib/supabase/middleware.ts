import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request: { headers: request.headers } });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder-anon-key",
    {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value;
        },
        set(name: string, value: string, options: any) {
          request.cookies.set({ name, value, ...options });
          response = NextResponse.next({
            request: { headers: request.headers },
          });
          response.cookies.set({ name, value, ...options });
        },
        remove(name: string, options: any) {
          request.cookies.set({ name, value: "", ...options });
          response = NextResponse.next({
            request: { headers: request.headers },
          });
          response.cookies.set({ name, value: "", ...options });
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  // Public routes
  if (
    pathname === "/" ||
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname.startsWith("/api/webhooks") ||
    pathname.startsWith("/api/auth")
  ) {
    return response;
  }

  // Redirect unauthenticated users to login
  if (!user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("redirect", pathname);
    return NextResponse.redirect(url);
  }

  // Attorney routes require internal staff
  if (pathname.startsWith("/attorney")) {
    const { data: profile } = await supabase
      .from("users")
      .select("is_internal_staff")
      .eq("id", user.id)
      .single();

    if (!profile?.is_internal_staff) {
      return NextResponse.redirect(new URL("/403", request.url));
    }
  }

  // Dashboard routes require active subscription
  if (pathname.startsWith("/dashboard")) {
    const { data: trust } = await supabase
      .from("trust_parties")
      .select("trust_id")
      .eq("user_id", user.id)
      .eq("party_type", "grantor")
      .single();

    if (trust) {
      const { data: billing } = await supabase
        .from("trust_billing_profiles")
        .select("accounting_active")
        .eq("trust_id", trust.trust_id)
        .single();

      if (!billing?.accounting_active) {
        return NextResponse.redirect(new URL("/onboarding/paywall", request.url));
      }
    }
  }

  return response;
}

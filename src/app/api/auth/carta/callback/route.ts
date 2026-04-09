// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  const error = searchParams.get("error");

  if (error) {
    console.error("Carta OAuth error:", error);
    return NextResponse.redirect(
      new URL("/onboarding/assets?error=carta_auth_failed", req.url)
    );
  }

  if (!code) {
    return NextResponse.redirect(
      new URL("/onboarding/assets?error=missing_code", req.url)
    );
  }

  try {
    const supabase = createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.redirect(new URL("/login", req.url));
    }

    // Exchange code for access token
    const tokenResponse = await fetch("https://login.carta.com/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grant_type: "authorization_code",
        code,
        client_id: process.env.CARTA_CLIENT_ID,
        client_secret: process.env.CARTA_CLIENT_SECRET,
        redirect_uri: `${process.env.NEXT_PUBLIC_APP_URL}/api/auth/carta/callback`,
      }),
    });

    if (!tokenResponse.ok) {
      throw new Error("Failed to exchange Carta token");
    }

    const tokenData = await tokenResponse.json();
    const accessToken = tokenData.access_token;

    // Get user's most recent trust
    const { data: trust } = await supabase
      .from("trusts")
      .select("id")
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    if (!trust) {
      return NextResponse.redirect(
        new URL("/onboarding/assets?error=no_trust", req.url)
      );
    }

    // Store connection
    await supabase.from("partner_connections").insert({
      trust_id: trust.id,
      provider: "carta",
      access_token_encrypted: accessToken, // In production, encrypt before storing
      status: "active",
    });

    // Fetch holdings from Carta
    const holdingsResponse = await fetch("https://api.carta.com/v1/holdings", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (holdingsResponse.ok) {
      const holdingsData = await holdingsResponse.json();
      const holdings = holdingsData.holdings || holdingsData.data || [];

      for (const holding of holdings) {
        await supabase.from("assets").insert({
          trust_id: trust.id,
          asset_name: holding.company_name || holding.issuer || "Unknown Company",
          asset_class: "equity",
          asset_sub_class: (holding.security_type || "common").toLowerCase(),
          current_value: holding.current_value || holding.fair_market_value || 0,
          ownership_status: "personal",
          metadata: {
            shares: holding.shares || holding.quantity || 0,
            grantType: holding.security_type || "Unknown",
            vestingStatus: holding.vesting_status || "Unknown",
            grantDate: holding.grant_date,
            exercisePrice: holding.exercise_price,
            cartaHoldingId: holding.id,
          },
        });
      }
    }

    return NextResponse.redirect(
      new URL("/onboarding/assets?carta=connected", req.url)
    );
  } catch (err: any) {
    console.error("Carta callback error:", err);
    return NextResponse.redirect(
      new URL("/onboarding/assets?error=carta_failed", req.url)
    );
  }
}

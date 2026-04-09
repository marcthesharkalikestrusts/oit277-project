import { NextResponse } from "next/server";

export async function GET() {
  const checks: Record<string, boolean> = {
    supabase: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
    anthropic: !!process.env.ANTHROPIC_API_KEY || process.env.NEXT_PUBLIC_ANTHROPIC_API_KEY,
    stripe: !!process.env.STRIPE_SECRET_KEY,
    plaid: !!process.env.PLAID_CLIENT_ID,
    resend: !!process.env.RESEND_API_KEY,
    docusign: !!process.env.DOCUSIGN_INTEGRATION_KEY,
  };

  const allHealthy = Object.values(checks).every(Boolean);

  return NextResponse.json(
    {
      status: allHealthy ? "healthy" : "degraded",
      checks,
      timestamp: new Date().toISOString(),
    },
    { status: allHealthy ? 200 : 503 }
  );
}

// @ts-nocheck
import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { Resend } from "resend";

function getResend() { return new Resend(process.env.RESEND_API_KEY || "re_placeholder"); }

export async function POST(request: NextRequest) {
  try {
    const supabase = createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { partnerName } = await request.json();

    const { data: profile } = await supabase
      .from("users")
      .select("full_name, email")
      .eq("id", user.id)
      .single();

    // Send email to Veros ops for manual introduction
    if (process.env.RESEND_API_KEY) {
      await getResend().emails.send({
        from: "Veros <noreply@veros.com>",
        to: process.env.ATTORNEY_EMAIL || "ops@veros.com",
        subject: `Marketplace Introduction Request: ${profile?.full_name} -> ${partnerName}`,
        html: `
          <h2>Introduction Request</h2>
          <p><strong>Client:</strong> ${profile?.full_name} (${profile?.email})</p>
          <p><strong>Professional:</strong> ${partnerName}</p>
          <p>Please facilitate this introduction.</p>
        `,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Marketplace intro error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

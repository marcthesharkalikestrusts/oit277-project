// @ts-nocheck
import { NextResponse, type NextRequest } from "next/server";
import { Resend } from "resend";
import { createServerSupabaseClient } from "@/lib/supabase/server";

function getResend() {
  return new Resend(process.env.RESEND_API_KEY || "re_placeholder");
}

export async function POST(request: NextRequest) {
  try {
    const { email } = await request.json();
    const supabase = createServerSupabaseClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: profile } = await supabase
      .from("users")
      .select("full_name")
      .eq("id", user.id)
      .single();

    const inviteUrl = `${process.env.NEXT_PUBLIC_APP_URL}/signup?invite=spouse&from=${user.id}`;

    if (process.env.RESEND_API_KEY) {
      await getResend().emails.send({
        from: "Veros <noreply@veros.com>",
        to: email,
        subject: `${profile?.full_name || "Your spouse"} invited you to co-create a trust on Veros`,
        html: `
          <h2>You've been invited to Veros</h2>
          <p>${profile?.full_name || "Your spouse"} is creating a joint revocable living trust and needs you to complete identity verification.</p>
          <p><a href="${inviteUrl}" style="display:inline-block;padding:12px 24px;background:#1a5fb4;color:#fff;border-radius:6px;text-decoration:none;">Complete Identity Verification</a></p>
          <p>This link will take you to create your Veros account and verify your identity.</p>
        `,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Invite spouse error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

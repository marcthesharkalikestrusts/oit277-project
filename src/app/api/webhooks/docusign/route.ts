// @ts-nocheck
import { NextResponse, type NextRequest } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { Resend } from "resend";

function getResend() { return new Resend(process.env.RESEND_API_KEY || "re_placeholder"); }

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const supabase = createServiceRoleClient();

    // DocuSign Connect webhook event
    const event = body.event;
    const envelopeId = body.data?.envelopeId || body.envelopeId;

    if (!envelopeId) {
      return NextResponse.json({ error: "No envelope ID" }, { status: 400 });
    }

    if (event === "envelope-completed") {
      // Find the signing packet
      const { data: packet } = await supabase
        .from("document_signing_packets")
        .select("id, trust_id")
        .eq("provider_packet_ref", envelopeId)
        .single();

      if (!packet) {
        return NextResponse.json({ error: "Packet not found" }, { status: 404 });
      }

      // Update packet status
      await supabase
        .from("document_signing_packets")
        .update({
          status: "completed",
          completed_at: new Date().toISOString(),
        })
        .eq("id", packet.id);

      // Update all signers
      await supabase
        .from("document_signers")
        .update({
          signature_status: "signed",
          signed_at: new Date().toISOString(),
        })
        .eq("packet_id", packet.id);

      // Transition trust to paywall
      await supabase
        .from("trusts")
        .update({ status: "paywall" })
        .eq("id", packet.trust_id);

      // Notify grantor
      const { data: grantorParty } = await supabase
        .from("trust_parties")
        .select("user_id")
        .eq("trust_id", packet.trust_id)
        .eq("party_type", "grantor")
        .single();

      if (grantorParty?.user_id) {
        const { data: user } = await supabase
          .from("users")
          .select("email, full_name")
          .eq("id", grantorParty.user_id)
          .single();

        if (user?.email && process.env.RESEND_API_KEY) {
          await getResend().emails.send({
            from: "Veros <noreply@veros.com>",
            to: user.email,
            subject: "Your trust documents have been signed!",
            html: `
              <h2>Documents Signed Successfully</h2>
              <p>Hi ${user.full_name || "there"},</p>
              <p>All documents in your trust package have been signed. You can now download your executed trust documents.</p>
              <p><a href="${process.env.NEXT_PUBLIC_APP_URL}/onboarding/paywall" style="display:inline-block;padding:12px 24px;background:#1a5fb4;color:#fff;border-radius:6px;text-decoration:none;">Download Documents</a></p>
            `,
          });
        }
      }

      // TODO: Download signed PDFs from DocuSign and store in Supabase Storage
    }

    return NextResponse.json({ received: true });
  } catch (error: any) {
    console.error("DocuSign webhook error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

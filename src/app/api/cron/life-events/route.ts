// @ts-nocheck
import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import Anthropic from "@anthropic-ai/sdk";
import { Resend } from "resend";

// Vercel Cron - runs daily
// vercel.json: { "crons": [{ "path": "/api/cron/life-events", "schedule": "0 9 * * *" }] }

function getAnthropic() { return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || process.env.NEXT_PUBLIC_ANTHROPIC_API_KEY || 'placeholder' }); }
function getResend() { return new Resend(process.env.RESEND_API_KEY || "re_placeholder"); }

export async function GET() {
  try {
    const supabase = createServiceRoleClient();

    // Get all active trusts with beneficiary parties
    const { data: activeTrusts } = await supabase
      .from("trusts")
      .select("id, legal_name")
      .eq("status", "active");

    if (!activeTrusts || activeTrusts.length === 0) {
      return NextResponse.json({ message: "No active trusts" });
    }

    let remindersCreated = 0;

    for (const trust of activeTrusts) {
      // Get beneficiaries with DOBs
      const { data: beneficiaries } = await supabase
        .from("trust_parties")
        .select("party_name, age_of_distribution")
        .eq("trust_id", trust.id)
        .eq("party_type", "beneficiary");

      if (!beneficiaries || beneficiaries.length === 0) continue;

      // Get distribution schedules
      const { data: schedules } = await supabase
        .from("distribution_schedules")
        .select("*")
        .eq("trust_id", trust.id)
        .eq("is_active", true);

      // Get grantor email
      const { data: grantorParty } = await supabase
        .from("trust_parties")
        .select("user_id")
        .eq("trust_id", trust.id)
        .eq("party_type", "grantor")
        .single();

      if (!grantorParty?.user_id) continue;

      const { data: grantorUser } = await supabase
        .from("users")
        .select("email, full_name")
        .eq("id", grantorParty.user_id)
        .single();

      if (!grantorUser?.email) continue;

      // Generate contextual reminders using Claude
      const context = `Trust: ${trust.legal_name}\nBeneficiaries: ${beneficiaries
        .map((b) => `${b.party_name} (distribution at age ${b.age_of_distribution})`)
        .join(", ")}\nDistribution schedules: ${schedules?.length || 0} active schedules\nToday's date: ${new Date().toISOString().split("T")[0]}`;

      try {
        const response = await getAnthropic().messages.create({
          model: "claude-sonnet-4-6",
          max_tokens: 300,
          system:
            "You generate brief, actionable life event reminders for a trust grantor. Output 1-2 sentences max per reminder. Only generate reminders if there's something genuinely worth acting on based on the data provided. If nothing is noteworthy, respond with 'NO_REMINDERS'.",
          messages: [
            {
              role: "user",
              content: `Based on this trust context, generate any relevant life event reminders:\n\n${context}`,
            },
          ],
        });

        const text =
          response.content[0].type === "text" ? response.content[0].text : "";

        if (text !== "NO_REMINDERS" && text.trim()) {
          // Create workflow task for the reminder
          await supabase.from("workflow_tasks").insert({
            trust_id: trust.id,
            task_type: "life_event_reminder",
            title: "Life Event Reminder",
            description: text,
            status: "pending",
            assigned_to: grantorParty.user_id,
          });

          // Send email
          if (process.env.RESEND_API_KEY) {
            await getResend().emails.send({
              from: "Veros <noreply@veros.com>",
              to: grantorUser.email,
              subject: `Veros Trust Reminder: ${trust.legal_name}`,
              html: `
                <h2>Trust Reminder</h2>
                <p>Hi ${grantorUser.full_name || "there"},</p>
                <p>${text}</p>
                <p><a href="${process.env.NEXT_PUBLIC_APP_URL}/dashboard" style="display:inline-block;padding:12px 24px;background:#1a5fb4;color:#fff;border-radius:6px;text-decoration:none;">View Dashboard</a></p>
              `,
            });
          }

          remindersCreated++;
        }
      } catch (aiErr) {
        console.error(`AI reminder generation failed for trust ${trust.id}:`, aiErr);
      }
    }

    return NextResponse.json({ remindersCreated, trustsChecked: activeTrusts.length });
  } catch (error: any) {
    console.error("Life events cron error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

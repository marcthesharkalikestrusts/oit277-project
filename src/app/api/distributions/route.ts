// @ts-nocheck
import { NextResponse, type NextRequest } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  try {
    const supabase = createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { trustId, assetId, beneficiaryPartyId, amount, purpose } =
      await request.json();

    // Verify user is grantor/trustee
    const { data: party } = await supabase
      .from("trust_parties")
      .select("party_type")
      .eq("trust_id", trustId)
      .eq("user_id", user.id)
      .in("party_type", ["grantor", "trustee"])
      .single();

    if (!party) {
      return NextResponse.json({ error: "Not authorized" }, { status: 403 });
    }

    // Create distribution request - auto-approved since grantor = trustee in MVP
    const { data: distRequest, error } = await supabase
      .from("distribution_requests")
      .insert({
        trust_id: trustId,
        asset_id: assetId,
        beneficiary_party_id: beneficiaryPartyId,
        amount,
        purpose,
        current_stage: "approved",
        final_status: "approved",
        approved_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;

    // Create ledger transaction
    await supabase.from("ledger_transactions").insert({
      trust_id: trustId,
      description: `Distribution: $${amount} - ${purpose || "General distribution"}`,
      transaction_date: new Date().toISOString().split("T")[0],
      entries: [
        {
          account: "Distributions Paid",
          debit: amount,
          credit: 0,
          description: `Distribution to beneficiary`,
        },
        {
          account: "Cash and Equivalents",
          debit: 0,
          credit: amount,
          description: `Cash outflow for distribution`,
        },
      ],
    });

    return NextResponse.json(distRequest);
  } catch (error: any) {
    console.error("Distribution error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const supabase = createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const trustId = searchParams.get("trustId");

    if (!trustId) {
      return NextResponse.json({ error: "trustId required" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("distribution_requests")
      .select("*, trust_parties(party_name)")
      .eq("trust_id", trustId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

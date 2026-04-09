// @ts-nocheck
import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";

// Auto-creates ledger entries from asset valuations and distribution requests
// Vercel Cron: runs daily after asset refresh

const CHART_OF_ACCOUNTS = [
  { name: "Trust Assets", account_type: "asset", normal_side: "debit" },
  { name: "Cash and Equivalents", account_type: "asset", normal_side: "debit" },
  { name: "Marketable Securities", account_type: "asset", normal_side: "debit" },
  { name: "Real Estate", account_type: "asset", normal_side: "debit" },
  { name: "Business Interests", account_type: "asset", normal_side: "debit" },
  { name: "Trust Principal", account_type: "equity", normal_side: "credit" },
  { name: "Distributions Paid", account_type: "expense", normal_side: "debit" },
  { name: "Investment Income", account_type: "income", normal_side: "credit" },
  { name: "Unrealised Gains/Losses", account_type: "income", normal_side: "credit" },
];

export async function GET() {
  try {
    const supabase = createServiceRoleClient();

    const { data: activeTrusts } = await supabase
      .from("trusts")
      .select("id")
      .eq("status", "active");

    if (!activeTrusts) return NextResponse.json({ message: "No active trusts" });

    let synced = 0;

    for (const trust of activeTrusts) {
      // Ensure chart of accounts exists
      const { data: existingAccounts } = await supabase
        .from("ledger_accounts")
        .select("id")
        .eq("trust_id", trust.id);

      if (!existingAccounts || existingAccounts.length === 0) {
        for (const account of CHART_OF_ACCOUNTS) {
          await supabase.from("ledger_accounts").insert({
            trust_id: trust.id,
            ...account,
          });
        }
      }

      // Get latest asset valuations created today
      const today = new Date().toISOString().split("T")[0];
      const { data: todayValuations } = await supabase
        .from("asset_valuations")
        .select("*, assets!inner(trust_id, asset_type, title)")
        .eq("assets.trust_id", trust.id)
        .gte("created_at", `${today}T00:00:00Z`);

      if (todayValuations && todayValuations.length > 0) {
        // Create a single ledger transaction for today's valuations
        const entries = todayValuations.map((v: any) => ({
          account: mapAssetTypeToAccount(v.assets.asset_type),
          debit: v.value,
          credit: 0,
          description: `Valuation update: ${v.assets.title}`,
        }));

        const totalValue = entries.reduce((sum: number, e: any) => sum + e.debit, 0);
        entries.push({
          account: "Trust Principal",
          debit: 0,
          credit: totalValue,
          description: "Balancing entry for asset valuations",
        });

        await supabase.from("ledger_transactions").insert({
          trust_id: trust.id,
          description: `Daily asset valuation sync - ${today}`,
          transaction_date: today,
          entries,
        });

        synced++;
      }

      // Sync distribution requests
      const { data: pendingDistributions } = await supabase
        .from("distribution_requests")
        .select("*")
        .eq("trust_id", trust.id)
        .eq("final_status", "approved")
        .is("paid_at", null);

      // These would be synced when they're actually paid
    }

    return NextResponse.json({ synced, trusts: activeTrusts.length });
  } catch (error: any) {
    console.error("Ledger sync error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

function mapAssetTypeToAccount(assetType: string): string {
  switch (assetType) {
    case "cash":
      return "Cash and Equivalents";
    case "securities":
      return "Marketable Securities";
    case "real_estate":
      return "Real Estate";
    case "equity":
      return "Business Interests";
    default:
      return "Trust Assets";
  }
}

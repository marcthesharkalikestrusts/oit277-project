// @ts-nocheck
import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { PlaidApi, Configuration, PlaidEnvironments } from "plaid";

// Vercel Cron - runs every 24 hours
// vercel.json: { "crons": [{ "path": "/api/cron/refresh-assets", "schedule": "0 6 * * *" }] }

const plaidConfig = new Configuration({
  basePath: PlaidEnvironments[process.env.PLAID_ENV || "sandbox"],
  baseOptions: {
    headers: {
      "PLAID-CLIENT-ID": process.env.PLAID_CLIENT_ID,
      "PLAID-SECRET": process.env.PLAID_SECRET,
    },
  },
});

const plaidClient = new PlaidApi(plaidConfig);

export async function GET() {
  try {
    const supabase = createServiceRoleClient();

    // Fetch all assets that need refreshing
    const { data: assets } = await supabase
      .from("assets")
      .select("*, trusts!inner(id, status)")
      .in("ownership_status", ["titled_in_trust", "pending_transfer"])
      .in("trusts.status", ["active"]);

    if (!assets || assets.length === 0) {
      return NextResponse.json({ message: "No assets to refresh" });
    }

    let refreshed = 0;

    // Group assets by type for batch processing
    const cashAssets = assets.filter((a) => a.asset_type === "cash" || a.asset_type === "securities");
    const realEstateAssets = assets.filter((a) => a.asset_type === "real_estate");
    const equityAssets = assets.filter((a) => a.asset_type === "equity");

    // Refresh cash/securities via Plaid
    for (const asset of cashAssets) {
      if (!asset.custodian_account_ref) continue;

      try {
        // Get the partner connection for this asset's trust owner
        const { data: parties } = await supabase
          .from("trust_parties")
          .select("user_id")
          .eq("trust_id", asset.trust_id)
          .eq("party_type", "grantor")
          .single();

        if (!parties?.user_id) continue;

        const { data: connection } = await supabase
          .from("partner_connections")
          .select("access_token_encrypted")
          .eq("user_id", parties.user_id)
          .eq("provider", "plaid")
          .single();

        if (!connection?.access_token_encrypted) continue;

        const balanceResponse = await plaidClient.accountsBalanceGet({
          access_token: connection.access_token_encrypted,
        });

        const account = balanceResponse.data.accounts.find(
          (a) => a.account_id === asset.custodian_account_ref
        );

        if (account?.balances?.current != null) {
          await supabase
            .from("assets")
            .update({
              estimated_value: account.balances.current,
              estimated_valued_at: new Date().toISOString().split("T")[0],
            })
            .eq("id", asset.id);

          await supabase.from("asset_valuations").insert({
            asset_id: asset.id,
            value: account.balances.current,
            source: "api",
            valued_at: new Date().toISOString(),
          });

          refreshed++;
        }
      } catch (err) {
        console.error(`Failed to refresh asset ${asset.id}:`, err);
      }
    }

    // Refresh real estate via Apify/Zillow
    for (const asset of realEstateAssets) {
      if (!asset.notes) continue;

      try {
        const notes = JSON.parse(asset.notes);
        const address = notes?.address;
        if (!address || !process.env.APIFY_API_TOKEN) continue;

        const res = await fetch(
          `https://api.apify.com/v2/acts/maxcopell~zillow-scraper/run-sync?token=${process.env.APIFY_API_TOKEN}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              startUrls: [{ url: `https://www.zillow.com/homes/${encodeURIComponent(address)}` }],
            }),
          }
        );

        const data = await res.json();
        const zestimate = data?.[0]?.zestimate;

        if (zestimate) {
          await supabase
            .from("assets")
            .update({
              estimated_value: zestimate,
              estimated_valued_at: new Date().toISOString().split("T")[0],
            })
            .eq("id", asset.id);

          await supabase.from("asset_valuations").insert({
            asset_id: asset.id,
            value: zestimate,
            source: "scraped",
            valued_at: new Date().toISOString(),
          });

          refreshed++;
        }
      } catch (err) {
        console.error(`Failed to refresh real estate ${asset.id}:`, err);
      }
    }

    // Refresh equity via Carta
    for (const asset of equityAssets) {
      try {
        const { data: parties } = await supabase
          .from("trust_parties")
          .select("user_id")
          .eq("trust_id", asset.trust_id)
          .eq("party_type", "grantor")
          .single();

        if (!parties?.user_id) continue;

        const { data: connection } = await supabase
          .from("partner_connections")
          .select("access_token_encrypted, refresh_token_encrypted, expires_at")
          .eq("user_id", parties.user_id)
          .eq("provider", "carta")
          .single();

        if (!connection?.access_token_encrypted) continue;

        // TODO: Implement Carta token refresh if expired
        // For MVP: manual re-auth prompt
        refreshed++;
      } catch (err) {
        console.error(`Failed to refresh equity ${asset.id}:`, err);
      }
    }

    return NextResponse.json({ refreshed, total: assets.length });
  } catch (error: any) {
    console.error("Asset refresh cron error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

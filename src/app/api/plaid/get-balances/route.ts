// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { PlaidApi, Configuration, PlaidEnvironments } from "plaid";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const plaidConfig = new Configuration({
  basePath: PlaidEnvironments[process.env.PLAID_ENV || "sandbox"],
  baseOptions: {
    headers: {
      "PLAID-CLIENT-ID": process.env.PLAID_CLIENT_ID!,
      "PLAID-SECRET": process.env.PLAID_SECRET!,
    },
  },
});

const plaidClient = new PlaidApi(plaidConfig);

export async function POST(req: NextRequest) {
  try {
    const supabase = createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { trustId } = await req.json();

    // Get stored Plaid connections for this trust
    const { data: connections } = await supabase
      .from("partner_connections")
      .select("*")
      .eq("trust_id", trustId)
      .eq("provider", "plaid")
      .eq("status", "active");

    if (!connections?.length) {
      return NextResponse.json({ balances: [] });
    }

    const allBalances = [];

    for (const connection of connections) {
      try {
        const response = await plaidClient.accountsBalanceGet({
          access_token: connection.access_token_encrypted, // In production, decrypt first
        });

        for (const account of response.data.accounts) {
          // Update asset with latest balance
          await supabase
            .from("assets")
            .update({
              current_value: account.balances.current || 0,
              last_synced_at: new Date().toISOString(),
            })
            .eq("trust_id", trustId)
            .eq("plaid_account_id", account.account_id);

          allBalances.push({
            accountId: account.account_id,
            name: account.name,
            balance: account.balances.current || 0,
            available: account.balances.available,
            type: account.type,
            subtype: account.subtype,
          });
        }
      } catch (err) {
        console.error("Balance fetch error for connection:", connection.id, err);
      }
    }

    return NextResponse.json({ balances: allBalances });
  } catch (err: any) {
    console.error("Get balances error:", err);
    return NextResponse.json({ error: "Failed to fetch balances" }, { status: 500 });
  }
}

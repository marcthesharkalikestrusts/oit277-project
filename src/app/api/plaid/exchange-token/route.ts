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

    const { publicToken, trustId, assetClass } = await req.json();

    // Exchange public token for access token
    const exchangeResponse = await plaidClient.itemPublicTokenExchange({
      public_token: publicToken,
    });

    const accessToken = exchangeResponse.data.access_token;
    const itemId = exchangeResponse.data.item_id;

    // Store encrypted connection
    await supabase.from("partner_connections").insert({
      trust_id: trustId,
      provider: "plaid",
      provider_item_id: itemId,
      access_token_encrypted: accessToken, // In production, encrypt before storing
      status: "active",
    });

    // Fetch accounts
    const accountsResponse = await plaidClient.accountsGet({
      access_token: accessToken,
    });

    const accounts = accountsResponse.data.accounts;

    // Create asset rows
    const insertedAccounts = [];
    for (const account of accounts) {
      const { data: asset } = await supabase
        .from("assets")
        .insert({
          trust_id: trustId,
          asset_name: account.name,
          asset_class: assetClass || "cash",
          asset_sub_class: account.subtype || account.type,
          current_value: account.balances.current || 0,
          ownership_status: "personal",
          account_mask: account.mask,
          plaid_account_id: account.account_id,
          metadata: {
            institutionName: accountsResponse.data.item.institution_id,
            officialName: account.official_name,
            type: account.type,
            subtype: account.subtype,
          },
        })
        .select()
        .single();

      if (asset) {
        insertedAccounts.push({
          id: asset.id,
          name: account.name,
          type: account.type,
          balance: account.balances.current || 0,
          mask: account.mask || "****",
          subtype: account.subtype || account.type,
        });
      }
    }

    return NextResponse.json({ accounts: insertedAccounts });
  } catch (err: any) {
    console.error("Plaid exchange error:", err?.response?.data || err);
    return NextResponse.json(
      { error: err?.response?.data?.error_message || "Failed to exchange token" },
      { status: 500 }
    );
  }
}

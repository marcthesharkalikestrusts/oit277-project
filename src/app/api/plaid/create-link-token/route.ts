import { NextRequest, NextResponse } from "next/server";
import { PlaidApi, Configuration, PlaidEnvironments, Products, CountryCode } from "plaid";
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

    const response = await plaidClient.linkTokenCreate({
      user: { client_user_id: user.id },
      client_name: "Veros Trust",
      products: [Products.Assets, Products.Identity, Products.Auth],
      country_codes: [CountryCode.Us],
      language: "en",
    });

    return NextResponse.json({ linkToken: response.data.link_token });
  } catch (err: any) {
    console.error("Plaid link token error:", err?.response?.data || err);
    return NextResponse.json(
      { error: err?.response?.data?.error_message || "Failed to create link token" },
      { status: 500 }
    );
  }
}

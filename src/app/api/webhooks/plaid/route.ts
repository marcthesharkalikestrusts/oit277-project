// @ts-nocheck
import { NextResponse, type NextRequest } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const supabase = createServiceRoleClient();

    const webhookType = body.webhook_type;
    const webhookCode = body.webhook_code;
    const itemId = body.item_id;

    switch (webhookCode) {
      case "ITEM_ERROR": {
        // Mark the connection as needing re-authentication
        await supabase
          .from("partner_connections")
          .update({ metadata: { error: body.error, needs_reauth: true } })
          .eq("provider", "plaid")
          .filter("metadata->item_id", "eq", itemId);
        break;
      }

      case "DEFAULT_UPDATE": {
        // New transactions available - could trigger balance refresh
        console.log("Plaid default update for item:", itemId);
        break;
      }

      case "TRANSACTIONS_REMOVED": {
        console.log("Plaid transactions removed for item:", itemId);
        break;
      }

      default:
        console.log(`Unhandled Plaid webhook: ${webhookType}/${webhookCode}`);
    }

    return NextResponse.json({ received: true });
  } catch (error: any) {
    console.error("Plaid webhook error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

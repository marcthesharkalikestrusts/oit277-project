// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createServiceRoleClient } from "@/lib/supabase/server";

function getStripe() { return new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_placeholder', {
  apiVersion: "2024-12-18.acacia" as any,
}); }

const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET!;

export async function POST(req: NextRequest) {
  const body = await req.text();
  const sig = req.headers.get("stripe-signature");

  if (!sig) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(body, sig, webhookSecret);
  } catch (err: any) {
    console.error("Webhook signature verification failed:", err.message);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const supabase = createServiceRoleClient();

  switch (event.type) {
    case "payment_intent.succeeded": {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;
      const { trustId, planTier, userId } = paymentIntent.metadata;

      if (trustId) {
        // Activate billing
        await supabase
          .from("trust_billing_profiles")
          .update({
            accounting_active: true,
            plan_tier: planTier || "document",
            last_payment_at: new Date().toISOString(),
          })
          .eq("trust_id", trustId);

        // Update trust status to asset connection step
        await supabase
          .from("trusts")
          .update({ status: "asset_connection" as any })
          .eq("id", trustId);
      }
      break;
    }

    case "customer.subscription.created": {
      const subscription = event.data.object as Stripe.Subscription;
      const { trustId, planTier } = subscription.metadata;

      if (trustId) {
        await supabase
          .from("trust_billing_profiles")
          .update({
            accounting_active: true,
            plan_tier: planTier || "annual",
            stripe_subscription_id: subscription.id,
          })
          .eq("trust_id", trustId);

        await supabase
          .from("trusts")
          .update({ status: "asset_connection" as any })
          .eq("id", trustId);
      }
      break;
    }

    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      const subscriptionId =
        typeof invoice.subscription === "string"
          ? invoice.subscription
          : invoice.subscription?.id;

      if (subscriptionId) {
        await supabase
          .from("trust_billing_profiles")
          .update({ accounting_active: false })
          .eq("stripe_subscription_id", subscriptionId);
      }
      break;
    }

    default:
      // Unhandled event type
      break;
  }

  return NextResponse.json({ received: true });
}

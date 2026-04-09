// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createServerSupabaseClient } from "@/lib/supabase/server";

function getStripe() { return new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_placeholder', {
  apiVersion: "2024-12-18.acacia" as any,
}); }

const PLAN_PRICES: Record<string, { amount: number; mode: "payment" | "subscription" }> = {
  document: { amount: 49700, mode: "payment" },
  annual: { amount: 99700, mode: "subscription" },
  premium: { amount: 199700, mode: "subscription" },
};

export async function POST(req: NextRequest) {
  try {
    const supabase = createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { planTier, trustId } = await req.json();
    const plan = PLAN_PRICES[planTier];
    if (!plan) {
      return NextResponse.json({ error: "Invalid plan tier" }, { status: 400 });
    }

    // Get or create Stripe customer
    const { data: profile } = await supabase
      .from("users")
      .select("full_name, email")
      .eq("id", user.id)
      .single();

    let customerId: string;
    const { data: billing } = await supabase
      .from("trust_billing_profiles")
      .select("stripe_customer_id")
      .eq("trust_id", trustId)
      .single();

    if (billing?.stripe_customer_id) {
      customerId = billing.stripe_customer_id;
    } else {
      const customer = await getStripe().customers.create({
        email: profile?.email || user.email,
        name: profile?.full_name || undefined,
        metadata: { userId: user.id, trustId },
      });
      customerId = customer.id;

      await supabase.from("trust_billing_profiles").upsert({
        trust_id: trustId,
        stripe_customer_id: customerId,
        plan_tier: planTier,
      });
    }

    if (plan.mode === "payment") {
      // One-time payment
      const paymentIntent = await getStripe().paymentIntents.create({
        amount: plan.amount,
        currency: "usd",
        customer: customerId,
        metadata: { trustId, planTier, userId: user.id },
        automatic_payment_methods: { enabled: true },
      });

      return NextResponse.json({ clientSecret: paymentIntent.client_secret });
    } else {
      // Subscription
      const priceId =
        planTier === "annual"
          ? process.env.STRIPE_ANNUAL_PRICE_ID
          : process.env.STRIPE_PREMIUM_PRICE_ID;

      if (priceId) {
        // Use existing Stripe Price
        const subscription = await getStripe().subscriptions.create({
          customer: customerId,
          items: [{ price: priceId }],
          payment_behavior: "default_incomplete",
          payment_settings: { save_default_payment_method: "on_subscription" },
          expand: ["latest_invoice.payment_intent"],
          metadata: { trustId, planTier, userId: user.id },
        });

        const invoice = subscription.latest_invoice as Stripe.Invoice;
        const paymentIntent = invoice.payment_intent as Stripe.PaymentIntent;

        return NextResponse.json({ clientSecret: paymentIntent.client_secret });
      } else {
        // Fallback: create a PaymentIntent for the subscription amount
        const paymentIntent = await getStripe().paymentIntents.create({
          amount: plan.amount,
          currency: "usd",
          customer: customerId,
          metadata: { trustId, planTier, userId: user.id },
          automatic_payment_methods: { enabled: true },
        });

        return NextResponse.json({ clientSecret: paymentIntent.client_secret });
      }
    }
  } catch (err: any) {
    console.error("Stripe error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

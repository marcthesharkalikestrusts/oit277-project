// @ts-nocheck
"use client";
import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useStripe, useElements } from "@stripe/react-stripe-js";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Check, Shield, FileText, Lock } from "lucide-react";

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!);

type PlanTier = "document" | "annual" | "premium";

interface PlanOption {
  tier: PlanTier;
  name: string;
  price: string;
  priceDetail: string;
  features: string[];
  recommended?: boolean;
}

const PLANS: PlanOption[] = [
  {
    tier: "document",
    name: "Trust Document Download",
    price: "$497",
    priceDetail: "one-time",
    features: [
      "Revocable living trust document",
      "Pour-over will",
      "Certificate of trust",
      "Digital download (PDF)",
    ],
  },
  {
    tier: "annual",
    name: "Annual Membership",
    price: "$997",
    priceDetail: "/year",
    recommended: true,
    features: [
      "Everything in Document Download",
      "Asset funding dashboard",
      "Plaid bank integration",
      "AI trust assistant",
      "Annual trust review",
      "Document vault",
    ],
  },
  {
    tier: "premium",
    name: "Premium",
    price: "$1,997",
    priceDetail: "/year",
    features: [
      "Everything in Annual Membership",
      "Attorney review of documents",
      "Priority support",
      "Carta equity integration",
      "Real estate deed preparation",
      "Family tree & distribution planning",
    ],
  },
];

function CheckoutForm({ planTier, trustId }: { planTier: PlanTier; trustId: string }) {
  const stripe = useStripe();
  const elements = useElements();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;

    setLoading(true);
    setError(null);

    const { error: submitError } = await elements.submit();
    if (submitError) {
      setError(submitError.message || "Payment failed");
      setLoading(false);
      return;
    }

    const { error: confirmError } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: `${window.location.origin}/onboarding/assets`,
      },
      redirect: "if_required",
    });

    if (confirmError) {
      setError(confirmError.message || "Payment failed");
      setLoading(false);
      return;
    }

    // Payment succeeded without redirect
    router.push("/onboarding/assets");
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <PaymentElement />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full" size="lg" disabled={!stripe || loading}>
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Processing...
          </>
        ) : (
          "Complete Purchase"
        )}
      </Button>
    </form>
  );
}

export default function PaywallPage() {
  const supabase = createClient();
  const [selectedPlan, setSelectedPlan] = useState<PlanTier | null>(null);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [trustId, setTrustId] = useState<string>("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadTrust() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: trust } = await supabase
        .from("trusts")
        .select("id")
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      if (trust) setTrustId(trust.id);
    }
    loadTrust();
  }, [supabase]);

  const handleSelectPlan = useCallback(
    async (tier: PlanTier) => {
      setSelectedPlan(tier);
      setLoading(true);
      setClientSecret(null);

      try {
        const res = await fetch("/api/stripe/create-payment-intent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ planTier: tier, trustId }),
        });
        const data = await res.json();
        if (data.clientSecret) {
          setClientSecret(data.clientSecret);
        } else {
          throw new Error(data.error || "Failed to create payment");
        }
      } catch (err: any) {
        console.error("Payment intent error:", err);
        setSelectedPlan(null);
      } finally {
        setLoading(false);
      }
    },
    [trustId]
  );

  return (
    <div className="space-y-8">
      {/* Blurred preview */}
      <div className="relative rounded-lg overflow-hidden border">
        <div className="blur-sm pointer-events-none p-8 bg-white">
          <div className="space-y-4">
            <h2 className="text-2xl font-serif font-bold text-center">
              REVOCABLE LIVING TRUST AGREEMENT
            </h2>
            <p className="text-sm text-muted-foreground text-center">
              This Revocable Living Trust Agreement is made and entered into on this
              date by and between the Grantor, hereinafter referred to as the
              Trustee...
            </p>
            <div className="h-40 bg-gradient-to-b from-transparent to-white" />
          </div>
        </div>
        <div className="absolute inset-0 flex items-center justify-center bg-black/5">
          <div className="text-center space-y-3">
            <Lock className="h-10 w-10 mx-auto text-primary" />
            <p className="font-semibold text-lg">Your trust document is ready</p>
            <p className="text-sm text-muted-foreground">
              Choose a plan below to unlock your documents
            </p>
          </div>
        </div>
      </div>

      {/* Pricing cards */}
      <div className="grid md:grid-cols-3 gap-4">
        {PLANS.map((plan) => (
          <Card
            key={plan.tier}
            className={`relative cursor-pointer transition-all ${
              selectedPlan === plan.tier
                ? "ring-2 ring-primary border-primary"
                : "hover:border-primary/50"
            } ${plan.recommended ? "border-primary" : ""}`}
            onClick={() => handleSelectPlan(plan.tier)}
          >
            {plan.recommended && (
              <Badge className="absolute -top-2.5 left-1/2 -translate-x-1/2">
                Recommended
              </Badge>
            )}
            <CardHeader className="pb-4">
              <CardTitle className="text-lg">{plan.name}</CardTitle>
              <CardDescription>
                <span className="text-3xl font-bold text-foreground">{plan.price}</span>{" "}
                <span className="text-muted-foreground">{plan.priceDetail}</span>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-sm">
                    <Check className="h-4 w-4 text-primary flex-shrink-0 mt-0.5" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Stripe Payment Element */}
      {loading && (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      )}

      {clientSecret && selectedPlan && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Payment Details</CardTitle>
          </CardHeader>
          <CardContent>
            <Elements
              stripe={stripePromise}
              options={{
                clientSecret,
                appearance: {
                  theme: "stripe",
                  variables: { colorPrimary: "#2563eb" },
                },
              }}
            >
              <CheckoutForm planTier={selectedPlan} trustId={trustId} />
            </Elements>
          </CardContent>
        </Card>
      )}

      {/* Trust badges */}
      <div className="flex items-center justify-center gap-6 text-xs text-muted-foreground">
        <div className="flex items-center gap-1">
          <Shield className="h-4 w-4" />
          <span>256-bit encryption</span>
        </div>
        <div className="flex items-center gap-1">
          <FileText className="h-4 w-4" />
          <span>Attorney-drafted</span>
        </div>
        <div className="flex items-center gap-1">
          <Lock className="h-4 w-4" />
          <span>Stripe secured</span>
        </div>
      </div>
    </div>
  );
}

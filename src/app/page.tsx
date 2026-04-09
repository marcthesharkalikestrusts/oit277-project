"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Shield, Clock, FileText, ArrowRight } from "lucide-react";

export default function LandingPage() {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50 to-white">
      {/* Nav */}
      <nav className="flex items-center justify-between px-8 py-6 max-w-7xl mx-auto">
        <div className="text-2xl font-bold text-primary">Veros</div>
        <div className="flex gap-4">
          <Button variant="ghost" onClick={() => router.push("/login")}>
            Log in
          </Button>
          <Button onClick={() => router.push("/signup")}>Get Started</Button>
        </div>
      </nav>

      {/* Hero */}
      <section className="max-w-4xl mx-auto px-8 py-24 text-center">
        <h1 className="text-5xl font-bold tracking-tight text-foreground mb-6">
          Your trust, set up in
          <br />
          <span className="text-primary">30 minutes</span> — not 6 months
        </h1>
        <p className="text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
          Veros uses AI to generate a personalised revocable living trust,
          connect your assets, and manage your estate — all in one platform
          built for tech professionals.
        </p>
        <Button size="lg" onClick={() => router.push("/signup")} className="text-lg px-8 py-6">
          Create Your Trust <ArrowRight className="ml-2 h-5 w-5" />
        </Button>
        <p className="text-sm text-muted-foreground mt-4">
          No credit card required to start. Attorney-reviewed.
        </p>
      </section>

      {/* Features */}
      <section className="max-w-5xl mx-auto px-8 py-16 grid md:grid-cols-3 gap-8">
        <FeatureCard
          icon={<Clock className="h-8 w-8 text-primary" />}
          title="30-Minute Setup"
          description="Answer a simple questionnaire and receive a personalised trust document, pour-over wills, powers of attorney, and healthcare directives."
        />
        <FeatureCard
          icon={<Shield className="h-8 w-8 text-primary" />}
          title="Attorney Reviewed"
          description="Every trust is reviewed by a licensed attorney before signing. Your documents are legally valid and customised to your state."
        />
        <FeatureCard
          icon={<FileText className="h-8 w-8 text-primary" />}
          title="Asset Dashboard"
          description="Connect bank accounts, brokerage, real estate, and equity. Track your trust value and complete funding in one place."
        />
      </section>

      {/* Pricing */}
      <section className="max-w-5xl mx-auto px-8 py-16">
        <h2 className="text-3xl font-bold text-center mb-12">Simple pricing</h2>
        <div className="grid md:grid-cols-3 gap-8">
          <PricingCard
            title="Trust Document"
            price="$497"
            period="one-time"
            features={[
              "Full signed document bundle",
              "Attorney review included",
              "30-day download access",
            ]}
          />
          <PricingCard
            title="Annual Membership"
            price="$997"
            period="/year"
            features={[
              "Everything in Trust Document",
              "Dashboard access",
              "Asset tracking",
              "AI trust assistant",
              "Unlimited document updates",
            ]}
            recommended
          />
          <PricingCard
            title="Premium"
            price="$1,997"
            period="/year"
            features={[
              "Everything in Annual",
              "5 attorney Q&A credits/year",
              "Distribution processing",
              "Marketplace access",
            ]}
          />
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t py-8 text-center text-sm text-muted-foreground">
        <p>Veros - Confidential & Proprietary</p>
      </footer>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="bg-white rounded-lg border p-6 shadow-sm">
      <div className="mb-4">{icon}</div>
      <h3 className="text-lg font-semibold mb-2">{title}</h3>
      <p className="text-muted-foreground text-sm">{description}</p>
    </div>
  );
}

function PricingCard({
  title,
  price,
  period,
  features,
  recommended,
}: {
  title: string;
  price: string;
  period: string;
  features: string[];
  recommended?: boolean;
}) {
  return (
    <div
      className={`relative bg-white rounded-lg border p-6 shadow-sm ${
        recommended ? "border-primary ring-2 ring-primary" : ""
      }`}
    >
      {recommended && (
        <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground text-xs font-medium px-3 py-1 rounded-full">
          Recommended
        </div>
      )}
      <h3 className="text-lg font-semibold mb-2">{title}</h3>
      <div className="mb-4">
        <span className="text-3xl font-bold">{price}</span>
        <span className="text-muted-foreground text-sm">{period}</span>
      </div>
      <ul className="space-y-2 text-sm">
        {features.map((f) => (
          <li key={f} className="flex items-center gap-2">
            <div className="h-1.5 w-1.5 rounded-full bg-primary" />
            {f}
          </li>
        ))}
      </ul>
    </div>
  );
}

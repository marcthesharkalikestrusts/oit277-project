"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Briefcase, Calculator, TrendingUp, Mail, Loader2 } from "lucide-react";

// MVP: Static directory of pre-vetted professionals
// No scheduling API - client clicks 'Request Introduction' -> email to Veros ops

const PARTNERS = [
  {
    category: "Estate Planning Attorneys",
    icon: Briefcase,
    partners: [
      {
        name: "Sarah Chen, Esq.",
        firm: "Chen & Associates",
        specialty: "High-net-worth estate planning, trust administration",
        location: "San Francisco, CA",
      },
      {
        name: "Michael Torres, Esq.",
        firm: "Pacific Trust Law",
        specialty: "Business succession, irrevocable trusts",
        location: "Palo Alto, CA",
      },
    ],
  },
  {
    category: "CPAs (Trust Tax)",
    icon: Calculator,
    partners: [
      {
        name: "David Park, CPA",
        firm: "Park Tax Advisory",
        specialty: "Trust tax returns, fiduciary accounting",
        location: "San Jose, CA",
      },
      {
        name: "Lisa Wang, CPA",
        firm: "Bay Area Tax Group",
        specialty: "RSU/ISO planning, trust income tax",
        location: "San Francisco, CA",
      },
    ],
  },
  {
    category: "Financial Advisors",
    icon: TrendingUp,
    partners: [
      {
        name: "James Mitchell, CFP",
        firm: "Veros Wealth Advisory",
        specialty: "Equity compensation planning, trust investment management",
        location: "San Francisco, CA",
      },
      {
        name: "Rebecca Hart, CFP",
        firm: "Hart Financial Planning",
        specialty: "Pre-IPO planning, concentrated stock positions",
        location: "Mountain View, CA",
      },
    ],
  },
];

export default function MarketplacePage() {
  const [requesting, setRequesting] = useState<string | null>(null);
  const [requested, setRequested] = useState<string[]>([]);

  async function handleRequestIntro(partnerName: string) {
    setRequesting(partnerName);
    try {
      await fetch("/api/marketplace/request-intro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ partnerName }),
      });
      setRequested([...requested, partnerName]);
    } catch {
      alert("Failed to send request. Please try again.");
    }
    setRequesting(null);
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Professional Marketplace</h1>
        <p className="text-muted-foreground mt-1">
          Pre-vetted professionals to help with your trust and estate planning needs.
        </p>
      </div>

      {PARTNERS.map((category) => {
        const Icon = category.icon;
        return (
          <div key={category.category} className="space-y-4">
            <div className="flex items-center gap-2">
              <Icon className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-semibold">{category.category}</h2>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              {category.partners.map((partner) => (
                <Card key={partner.name}>
                  <CardContent className="pt-6 space-y-3">
                    <div>
                      <p className="font-semibold">{partner.name}</p>
                      <p className="text-sm text-muted-foreground">{partner.firm}</p>
                    </div>
                    <p className="text-sm">{partner.specialty}</p>
                    <div className="flex items-center justify-between">
                      <Badge variant="secondary">{partner.location}</Badge>
                      {requested.includes(partner.name) ? (
                        <Badge variant="outline" className="text-green-600 border-green-200">
                          Introduction requested
                        </Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRequestIntro(partner.name)}
                          disabled={requesting === partner.name}
                        >
                          {requesting === partner.name ? (
                            <Loader2 className="h-3 w-3 animate-spin mr-1" />
                          ) : (
                            <Mail className="h-3 w-3 mr-1" />
                          )}
                          Request Introduction
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

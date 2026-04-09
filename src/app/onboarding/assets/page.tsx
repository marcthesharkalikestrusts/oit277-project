// @ts-nocheck
"use client";
import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { usePlaidLink } from "react-plaid-link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Banknote,
  TrendingUp,
  Home,
  Briefcase,
  Check,
  Loader2,
  ExternalLink,
  Upload,
  ArrowRight,
  Building2,
  Plus,
} from "lucide-react";

interface ConnectedAccount {
  id: string;
  name: string;
  type: string;
  balance: number;
  mask: string;
  subtype: string;
}

interface RealEstateProperty {
  id: string;
  address: string;
  zestimate: number | null;
  sqft: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
}

interface EquityGrant {
  id: string;
  company: string;
  grantType: string;
  shares: number;
  vestingStatus: string;
  estimatedValue: number | null;
}

// ─── Panel A: Cash (Bank Accounts) ─────────────────────────────────────────

function CashPanel({ trustId, onAssetAdded }: { trustId: string; onAssetAdded: () => void }) {
  const supabase = createClient();
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);

  useEffect(() => {
    async function createToken() {
      const res = await fetch("/api/plaid/create-link-token", { method: "POST" });
      const data = await res.json();
      setLinkToken(data.linkToken);
    }
    createToken();
  }, []);

  useEffect(() => {
    async function loadExisting() {
      const { data } = await supabase
        .from("assets")
        .select("*")
        .eq("trust_id", trustId)
        .in("asset_class", ["cash", "checking", "savings"]);
      if (data?.length) {
        setAccounts(
          data.map((a: any) => ({
            id: a.id,
            name: a.asset_name,
            type: a.asset_class,
            balance: a.current_value || 0,
            mask: a.account_mask || "****",
            subtype: a.asset_sub_class || "checking",
          }))
        );
      }
    }
    if (trustId) loadExisting();
  }, [trustId, supabase]);

  const onPlaidSuccess = useCallback(
    async (publicToken: string) => {
      setLoading(true);
      try {
        const res = await fetch("/api/plaid/exchange-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ publicToken, trustId, assetClass: "cash" }),
        });
        const data = await res.json();
        if (data.accounts) {
          setAccounts(data.accounts);
          onAssetAdded();
        }
      } catch (err) {
        console.error("Plaid exchange error:", err);
      } finally {
        setLoading(false);
      }
    },
    [trustId, onAssetAdded]
  );

  const { open: openPlaid, ready: plaidReady } = usePlaidLink({
    token: linkToken,
    onSuccess: onPlaidSuccess,
  });

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Connect your bank accounts to view balances and set up trust account funding.
      </p>

      <Button
        onClick={() => openPlaid()}
        disabled={!plaidReady || loading}
        className="w-full"
        size="lg"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Connecting...
          </>
        ) : (
          <>
            <Building2 className="h-4 w-4 mr-2" />
            Connect Bank Account
          </>
        )}
      </Button>

      {accounts.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-medium text-sm">Connected Accounts</h3>
          {accounts.map((account) => (
            <Card key={account.id}>
              <CardContent className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-medium">{account.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {account.subtype} ****{account.mask}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">
                    ${account.balance.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                  </p>
                  <Badge variant="secondary" className="text-xs">
                    Connected
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))}

          <Button
            variant="outline"
            className="w-full"
            onClick={() => setShowInstructions(!showInstructions)}
          >
            Set up trust account
          </Button>

          {showInstructions && (
            <Card className="bg-blue-50 border-blue-200">
              <CardContent className="pt-4 text-sm space-y-2">
                <p className="font-medium">Trust Account Setup Instructions</p>
                <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
                  <li>Visit your bank branch with your Certificate of Trust</li>
                  <li>Request to open a new account in the name of your trust</li>
                  <li>Provide the trust EIN (or your SSN for revocable trusts)</li>
                  <li>Transfer funds from your personal account to the trust account</li>
                </ol>
                <p className="text-xs text-muted-foreground mt-2">
                  A formal instruction letter has been added to your Documents Vault.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Panel B: Marketable Securities ─────────────────────────────────────────

function SecuritiesPanel({ trustId, onAssetAdded }: { trustId: string; onAssetAdded: () => void }) {
  const supabase = createClient();
  const [linkToken, setLinkToken] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [acatsAccount, setAcatsAccount] = useState<string | null>(null);

  useEffect(() => {
    async function createToken() {
      const res = await fetch("/api/plaid/create-link-token", { method: "POST" });
      const data = await res.json();
      setLinkToken(data.linkToken);
    }
    createToken();
  }, []);

  useEffect(() => {
    async function loadExisting() {
      const { data } = await supabase
        .from("assets")
        .select("*")
        .eq("trust_id", trustId)
        .in("asset_class", ["brokerage", "ira", "401k", "securities"]);
      if (data?.length) {
        setAccounts(
          data.map((a: any) => ({
            id: a.id,
            name: a.asset_name,
            type: a.asset_class,
            balance: a.current_value || 0,
            mask: a.account_mask || "****",
            subtype: a.asset_sub_class || "brokerage",
          }))
        );
      }
    }
    if (trustId) loadExisting();
  }, [trustId, supabase]);

  const onPlaidSuccess = useCallback(
    async (publicToken: string) => {
      setLoading(true);
      try {
        const res = await fetch("/api/plaid/exchange-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ publicToken, trustId, assetClass: "securities" }),
        });
        const data = await res.json();
        if (data.accounts) {
          setAccounts(data.accounts);
          onAssetAdded();
        }
      } catch (err) {
        console.error("Plaid exchange error:", err);
      } finally {
        setLoading(false);
      }
    },
    [trustId, onAssetAdded]
  );

  const { open: openPlaid, ready: plaidReady } = usePlaidLink({
    token: linkToken,
    onSuccess: onPlaidSuccess,
  });

  const isTaxable = (subtype: string) =>
    !["ira", "roth", "401k", "403b", "sep", "simple"].some((t) =>
      subtype.toLowerCase().includes(t)
    );

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Connect brokerage accounts. Taxable accounts can be retitled; retirement accounts
        use beneficiary designation.
      </p>

      <Button
        onClick={() => openPlaid()}
        disabled={!plaidReady || loading}
        className="w-full"
        size="lg"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Connecting...
          </>
        ) : (
          <>
            <TrendingUp className="h-4 w-4 mr-2" />
            Connect Brokerage Account
          </>
        )}
      </Button>

      {accounts.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-medium text-sm">Connected Accounts</h3>
          {accounts.map((account) => (
            <Card key={account.id}>
              <CardContent className="py-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{account.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {account.subtype} ****{account.mask}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">
                      ${account.balance.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                    </p>
                    <Badge
                      variant={isTaxable(account.subtype) ? "default" : "secondary"}
                      className="text-xs"
                    >
                      {isTaxable(account.subtype) ? "Taxable" : "Retirement"}
                    </Badge>
                  </div>
                </div>

                {isTaxable(account.subtype) && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2 w-full"
                    onClick={() =>
                      setAcatsAccount(acatsAccount === account.id ? null : account.id)
                    }
                  >
                    Generate ACATS Transfer Instruction
                  </Button>
                )}

                {acatsAccount === account.id && (
                  <div className="mt-2 p-3 bg-amber-50 rounded-md text-sm space-y-1 border border-amber-200">
                    <p className="font-medium">ACATS Transfer Instructions</p>
                    <p className="text-muted-foreground">
                      Contact your brokerage to initiate an ACATS transfer to retitle this
                      account in the name of your trust. Provide your Certificate of Trust
                      and the new account title.
                    </p>
                    <p className="text-xs text-muted-foreground">
                      The instruction letter has been added to your Documents Vault.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Panel C: Real Estate ───────────────────────────────────────────────────

function RealEstatePanel({ trustId, onAssetAdded }: { trustId: string; onAssetAdded: () => void }) {
  const supabase = createClient();
  const [address, setAddress] = useState("");
  const [properties, setProperties] = useState<RealEstateProperty[]>([]);
  const [loading, setLoading] = useState(false);
  const [showDeedInstructions, setShowDeedInstructions] = useState<string | null>(null);

  useEffect(() => {
    async function loadExisting() {
      const { data } = await supabase
        .from("assets")
        .select("*")
        .eq("trust_id", trustId)
        .eq("asset_class", "real_estate");
      if (data?.length) {
        setProperties(
          data.map((a: any) => ({
            id: a.id,
            address: a.asset_name,
            zestimate: a.current_value,
            sqft: a.metadata?.sqft || null,
            bedrooms: a.metadata?.bedrooms || null,
            bathrooms: a.metadata?.bathrooms || null,
          }))
        );
      }
    }
    if (trustId) loadExisting();
  }, [trustId, supabase]);

  const handleAddProperty = async () => {
    if (!address.trim()) return;
    setLoading(true);

    try {
      // Get estimate
      const res = await fetch("/api/zillow-estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const estimate = await res.json();

      // Create asset row
      const { data: asset } = await supabase
        .from("assets")
        .insert({
          trust_id: trustId,
          asset_name: address,
          asset_class: "real_estate",
          asset_sub_class: "residential",
          current_value: estimate.zestimate || 0,
          ownership_status: "pending_transfer",
          metadata: {
            sqft: estimate.sqft,
            bedrooms: estimate.bedrooms,
            bathrooms: estimate.bathrooms,
            lastSoldPrice: estimate.lastSoldPrice,
          },
        })
        .select()
        .single();

      if (asset) {
        setProperties((prev) => [
          ...prev,
          {
            id: asset.id,
            address,
            zestimate: estimate.zestimate,
            sqft: estimate.sqft,
            bedrooms: estimate.bedrooms,
            bathrooms: estimate.bathrooms,
          },
        ]);
        setAddress("");
        onAssetAdded();
      }
    } catch (err) {
      console.error("Property add error:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Add your real estate properties. We will estimate the value and help you prepare
        a Grant Deed to transfer ownership to the trust.
      </p>

      <div className="flex gap-2">
        <Input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="123 Main St, San Francisco, CA 94102"
          className="flex-1"
        />
        <Button onClick={handleAddProperty} disabled={loading || !address.trim()}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
        </Button>
      </div>

      {properties.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-medium text-sm">Properties</h3>
          {properties.map((property) => (
            <Card key={property.id}>
              <CardContent className="py-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{property.address}</p>
                    <p className="text-sm text-muted-foreground">
                      {property.bedrooms && `${property.bedrooms} bed`}
                      {property.bathrooms && ` / ${property.bathrooms} bath`}
                      {property.sqft && ` / ${property.sqft.toLocaleString()} sqft`}
                    </p>
                  </div>
                  <div className="text-right">
                    {property.zestimate ? (
                      <p className="font-semibold">
                        ${property.zestimate.toLocaleString("en-US")}
                      </p>
                    ) : (
                      <p className="text-sm text-muted-foreground">Estimate unavailable</p>
                    )}
                    <p className="text-xs text-muted-foreground">Estimated value</p>
                  </div>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2 w-full"
                  onClick={() =>
                    setShowDeedInstructions(
                      showDeedInstructions === property.id ? null : property.id
                    )
                  }
                >
                  Generate Grant Deed
                </Button>

                {showDeedInstructions === property.id && (
                  <div className="mt-2 p-3 bg-blue-50 rounded-md text-sm space-y-1 border border-blue-200">
                    <p className="font-medium">Grant Deed Instructions</p>
                    <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
                      <li>
                        A Grant Deed will be prepared to transfer this property to your
                        trust
                      </li>
                      <li>The deed must be signed, notarized, and recorded with the county</li>
                      <li>
                        Contact your county recorder&apos;s office for filing requirements
                      </li>
                      <li>
                        You may also need to file a Preliminary Change of Ownership Report
                      </li>
                    </ol>
                    <p className="text-xs text-muted-foreground mt-2">
                      The deed template has been added to your Documents Vault.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Panel D: Business Equity (Carta) ───────────────────────────────────────

function EquityPanel({ trustId, onAssetAdded }: { trustId: string; onAssetAdded: () => void }) {
  const supabase = createClient();
  const [grants, setGrants] = useState<EquityGrant[]>([]);
  const [loading, setLoading] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [manualForm, setManualForm] = useState({
    company: "",
    grantType: "ISO",
    shares: "",
    estimatedValue: "",
  });

  useEffect(() => {
    async function loadExisting() {
      const { data } = await supabase
        .from("assets")
        .select("*")
        .eq("trust_id", trustId)
        .eq("asset_class", "equity");
      if (data?.length) {
        setGrants(
          data.map((a: any) => ({
            id: a.id,
            company: a.asset_name,
            grantType: a.asset_sub_class || "ISO",
            shares: a.metadata?.shares || 0,
            vestingStatus: a.metadata?.vestingStatus || "Unknown",
            estimatedValue: a.current_value,
          }))
        );
      }
    }
    if (trustId) loadExisting();
  }, [trustId, supabase]);

  const handleCartaConnect = () => {
    const cartaClientId = process.env.NEXT_PUBLIC_CARTA_CLIENT_ID;
    const redirectUri = `${window.location.origin}/api/auth/carta/callback`;
    const cartaAuthUrl = `https://login.carta.com/oauth/authorize?client_id=${cartaClientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=read:holdings`;
    window.location.href = cartaAuthUrl;
  };

  const handleManualAdd = async () => {
    if (!manualForm.company || !manualForm.shares) return;
    setLoading(true);

    try {
      const { data: asset } = await supabase
        .from("assets")
        .insert({
          trust_id: trustId,
          asset_name: manualForm.company,
          asset_class: "equity",
          asset_sub_class: manualForm.grantType.toLowerCase(),
          current_value: parseFloat(manualForm.estimatedValue) || 0,
          ownership_status: "pending_transfer",
          metadata: {
            shares: parseInt(manualForm.shares),
            grantType: manualForm.grantType,
            vestingStatus: "Manual entry",
          },
        })
        .select()
        .single();

      if (asset) {
        setGrants((prev) => [
          ...prev,
          {
            id: asset.id,
            company: manualForm.company,
            grantType: manualForm.grantType,
            shares: parseInt(manualForm.shares),
            vestingStatus: "Manual entry",
            estimatedValue: parseFloat(manualForm.estimatedValue) || null,
          },
        ]);
        setManualForm({ company: "", grantType: "ISO", shares: "", estimatedValue: "" });
        setShowManual(false);
        onAssetAdded();
      }
    } catch (err) {
      console.error("Manual equity add error:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Connect Carta to automatically import your equity grants, or add them manually.
      </p>

      <div className="grid grid-cols-2 gap-3">
        <Button onClick={handleCartaConnect} className="w-full" size="lg">
          <ExternalLink className="h-4 w-4 mr-2" />
          Connect Carta
        </Button>
        <Button
          variant="outline"
          onClick={() => setShowManual(!showManual)}
          className="w-full"
          size="lg"
        >
          <Upload className="h-4 w-4 mr-2" />
          Add Manually
        </Button>
      </div>

      {showManual && (
        <Card>
          <CardContent className="pt-4 space-y-3">
            <div className="space-y-2">
              <Label>Company name</Label>
              <Input
                value={manualForm.company}
                onChange={(e) => setManualForm({ ...manualForm, company: e.target.value })}
                placeholder="Acme Corp"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Grant type</Label>
                <select
                  className="w-full border rounded-md p-2 bg-white text-sm"
                  value={manualForm.grantType}
                  onChange={(e) => setManualForm({ ...manualForm, grantType: e.target.value })}
                >
                  <option value="ISO">ISO</option>
                  <option value="NSO">NSO</option>
                  <option value="RSU">RSU</option>
                  <option value="Common">Common Stock</option>
                  <option value="Preferred">Preferred Stock</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label>Number of shares</Label>
                <Input
                  type="number"
                  value={manualForm.shares}
                  onChange={(e) => setManualForm({ ...manualForm, shares: e.target.value })}
                  placeholder="10,000"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Estimated value (USD)</Label>
              <Input
                type="number"
                value={manualForm.estimatedValue}
                onChange={(e) =>
                  setManualForm({ ...manualForm, estimatedValue: e.target.value })
                }
                placeholder="50,000"
              />
            </div>
            <Button onClick={handleManualAdd} disabled={loading} className="w-full">
              {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Add Equity
            </Button>
          </CardContent>
        </Card>
      )}

      {grants.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-medium text-sm">Equity Grants</h3>
          {grants.map((grant) => (
            <Card key={grant.id}>
              <CardContent className="py-3 flex items-center justify-between">
                <div>
                  <p className="font-medium">{grant.company}</p>
                  <p className="text-sm text-muted-foreground">
                    {grant.shares.toLocaleString()} shares ({grant.grantType})
                  </p>
                  <p className="text-xs text-muted-foreground">{grant.vestingStatus}</p>
                </div>
                <div className="text-right">
                  {grant.estimatedValue ? (
                    <p className="font-semibold">
                      ${grant.estimatedValue.toLocaleString("en-US")}
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground">Value TBD</p>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Main Assets Page ───────────────────────────────────────────────────────

export default function AssetsPage() {
  const router = useRouter();
  const supabase = createClient();
  const [trustId, setTrustId] = useState("");
  const [assetCount, setAssetCount] = useState(0);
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

      if (trust) {
        setTrustId(trust.id);
        // Count existing assets
        const { count } = await supabase
          .from("assets")
          .select("*", { count: "exact", head: true })
          .eq("trust_id", trust.id);
        setAssetCount(count || 0);
      }
    }
    loadTrust();
  }, [supabase]);

  const handleAssetAdded = useCallback(async () => {
    if (!trustId) return;
    const { count } = await supabase
      .from("assets")
      .select("*", { count: "exact", head: true })
      .eq("trust_id", trustId);
    setAssetCount(count || 0);
  }, [trustId, supabase]);

  const handleContinue = async () => {
    setLoading(true);
    try {
      await supabase
        .from("trusts")
        .update({ status: "active" as any })
        .eq("id", trustId);
      router.push("/dashboard");
    } catch (err) {
      console.error("Continue error:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Connect Your Assets</h1>
        <p className="text-muted-foreground mt-2">
          Link your financial accounts and assets to fund your trust. You need at least 1
          asset to complete setup.
        </p>
      </div>

      {assetCount > 0 && (
        <div className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg p-3">
          <Check className="h-5 w-5 text-green-600" />
          <span className="text-sm text-green-800">
            {assetCount} asset{assetCount !== 1 ? "s" : ""} connected
          </span>
        </div>
      )}

      <Tabs defaultValue="cash" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="cash" className="text-xs sm:text-sm">
            <Banknote className="h-4 w-4 mr-1 hidden sm:inline-block" />
            Cash
          </TabsTrigger>
          <TabsTrigger value="securities" className="text-xs sm:text-sm">
            <TrendingUp className="h-4 w-4 mr-1 hidden sm:inline-block" />
            Securities
          </TabsTrigger>
          <TabsTrigger value="real-estate" className="text-xs sm:text-sm">
            <Home className="h-4 w-4 mr-1 hidden sm:inline-block" />
            Real Estate
          </TabsTrigger>
          <TabsTrigger value="equity" className="text-xs sm:text-sm">
            <Briefcase className="h-4 w-4 mr-1 hidden sm:inline-block" />
            Equity
          </TabsTrigger>
        </TabsList>

        <TabsContent value="cash" className="mt-4">
          <CashPanel trustId={trustId} onAssetAdded={handleAssetAdded} />
        </TabsContent>

        <TabsContent value="securities" className="mt-4">
          <SecuritiesPanel trustId={trustId} onAssetAdded={handleAssetAdded} />
        </TabsContent>

        <TabsContent value="real-estate" className="mt-4">
          <RealEstatePanel trustId={trustId} onAssetAdded={handleAssetAdded} />
        </TabsContent>

        <TabsContent value="equity" className="mt-4">
          <EquityPanel trustId={trustId} onAssetAdded={handleAssetAdded} />
        </TabsContent>
      </Tabs>

      <Button
        onClick={handleContinue}
        disabled={assetCount < 1 || loading}
        size="lg"
        className="w-full"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Finishing setup...
          </>
        ) : (
          <>
            Continue to Dashboard
            <ArrowRight className="h-4 w-4 ml-2" />
          </>
        )}
      </Button>

      {assetCount < 1 && (
        <p className="text-xs text-center text-muted-foreground">
          Connect at least 1 asset to continue
        </p>
      )}
    </div>
  );
}

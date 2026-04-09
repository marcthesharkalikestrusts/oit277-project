// @ts-nocheck
"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency, formatPercent } from "@/lib/utils";
import {
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import {
  Bell,
  Download,
  Edit2,
  Check,
  Circle,
  ChevronRight,
  MessageSquare,
  X,
  Send,
  Loader2,
  TrendingUp,
  Users,
  FileText,
  ArrowUpRight,
} from "lucide-react";

// ─── Types ──────────────────────────────────────────────────────────────────

interface Trust {
  id: string;
  legal_name: string;
  status: string;
}

interface Asset {
  id: string;
  asset_name: string;
  asset_class: string;
  asset_sub_class: string | null;
  current_value: number;
  ownership_status: string;
  last_synced_at: string | null;
}

interface TrustParty {
  id: string;
  party_name: string;
  party_type: string;
  share_percent: number | null;
  age_of_distribution: number | null;
}

interface Document {
  id: string;
  document_type: string;
  file_name: string;
  storage_path: string;
  created_at: string;
}

interface TodoItem {
  id: string;
  label: string;
  completed: boolean;
  action?: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

// ─── Constants ──────────────────────────────────────────────────────────────

const ASSET_COLORS: Record<string, string> = {
  cash: "#3b82f6",
  checking: "#3b82f6",
  savings: "#60a5fa",
  securities: "#8b5cf6",
  brokerage: "#8b5cf6",
  ira: "#a78bfa",
  "401k": "#a78bfa",
  real_estate: "#10b981",
  equity: "#f59e0b",
};

const ASSET_LABELS: Record<string, string> = {
  cash: "Cash",
  checking: "Cash",
  savings: "Cash",
  securities: "Securities",
  brokerage: "Securities",
  ira: "Retirement",
  "401k": "Retirement",
  real_estate: "Real Estate",
  equity: "Equity",
};

const PROJECTION_YEARS = [0, 5, 10, 20, 30];

// ─── Asset Summary Card ─────────────────────────────────────────────────────

function AssetSummaryCard({ assets }: { assets: Asset[] }) {
  const totalValue = assets.reduce((sum, a) => sum + (a.current_value || 0), 0);

  // Group by asset class for donut chart
  const classMap: Record<string, number> = {};
  for (const asset of assets) {
    const label = ASSET_LABELS[asset.asset_class] || asset.asset_class;
    classMap[label] = (classMap[label] || 0) + (asset.current_value || 0);
  }

  const pieData = Object.entries(classMap).map(([name, value]) => ({ name, value }));
  const colors = Object.entries(classMap).map(([name]) => {
    const assetClass = Object.entries(ASSET_LABELS).find(([, v]) => v === name)?.[0];
    return ASSET_COLORS[assetClass || "cash"] || "#94a3b8";
  });

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Total Trust Value</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-4xl font-bold">{formatCurrency(totalValue)}</p>
            <p className="text-sm text-muted-foreground mt-1 flex items-center gap-1">
              <TrendingUp className="h-3 w-3" />
              Across {assets.length} asset{assets.length !== 1 ? "s" : ""}
            </p>
          </div>
          {pieData.length > 0 && (
            <div className="w-40 h-40">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={40}
                    outerRadius={65}
                    paddingAngle={2}
                    dataKey="value"
                  >
                    {pieData.map((_, i) => (
                      <Cell key={i} fill={colors[i]} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    formatter={(value: number) => formatCurrency(value)}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
        {/* Legend */}
        <div className="flex flex-wrap gap-3 mt-4">
          {pieData.map((entry, i) => (
            <div key={entry.name} className="flex items-center gap-1.5 text-xs">
              <div
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: colors[i] }}
              />
              <span className="text-muted-foreground">
                {entry.name}: {formatCurrency(entry.value)}
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ─── To-Do Checklist ────────────────────────────────────────────────────────

function TodoChecklist({ trust, assets }: { trust: Trust; assets: Asset[] }) {
  const todos: TodoItem[] = [];

  const hasCash = assets.some((a) =>
    ["cash", "checking", "savings"].includes(a.asset_class)
  );
  const hasSecurities = assets.some((a) =>
    ["securities", "brokerage"].includes(a.asset_class)
  );
  const hasRealEstate = assets.some((a) => a.asset_class === "real_estate");
  const hasEquity = assets.some((a) => a.asset_class === "equity");

  const retitledAssets = assets.filter((a) => a.ownership_status === "trust_titled");

  todos.push({
    id: "sign-docs",
    label: "Sign and notarize trust documents",
    completed: trust.status === "active",
    action: "/dashboard/documents",
  });

  todos.push({
    id: "connect-bank",
    label: "Connect a bank account",
    completed: hasCash,
    action: "/onboarding/assets",
  });

  todos.push({
    id: "connect-brokerage",
    label: "Connect brokerage accounts",
    completed: hasSecurities,
    action: "/onboarding/assets",
  });

  todos.push({
    id: "add-property",
    label: "Add real estate properties",
    completed: hasRealEstate,
    action: "/onboarding/assets",
  });

  todos.push({
    id: "retitle-assets",
    label: "Retitle at least one asset to the trust",
    completed: retitledAssets.length > 0,
  });

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Funding Checklist</CardTitle>
        <CardDescription>
          {todos.filter((t) => t.completed).length} of {todos.length} complete
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2">
          {todos.map((todo) => (
            <li
              key={todo.id}
              className="flex items-center justify-between py-1.5"
            >
              <div className="flex items-center gap-2">
                {todo.completed ? (
                  <Check className="h-4 w-4 text-green-600" />
                ) : (
                  <Circle className="h-4 w-4 text-muted-foreground" />
                )}
                <span
                  className={`text-sm ${
                    todo.completed ? "line-through text-muted-foreground" : ""
                  }`}
                >
                  {todo.label}
                </span>
              </div>
              {!todo.completed && todo.action && (
                <Button variant="ghost" size="sm" asChild>
                  <a href={todo.action}>
                    <ChevronRight className="h-4 w-4" />
                  </a>
                </Button>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

// ─── Family Tree ────────────────────────────────────────────────────────────

function FamilyTree({ parties }: { parties: TrustParty[] }) {
  const grantors = parties.filter((p) => p.party_type === "grantor");
  const beneficiaries = parties.filter((p) => p.party_type === "beneficiary");

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg flex items-center gap-2">
          <Users className="h-5 w-5" />
          Family Tree
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col items-center gap-4">
          {/* Grantors */}
          <div className="flex gap-3">
            {grantors.map((g) => (
              <div
                key={g.id}
                className="px-4 py-2 bg-primary/10 rounded-lg text-center"
              >
                <p className="text-xs text-muted-foreground">Grantor</p>
                <p className="font-medium text-sm">{g.party_name}</p>
              </div>
            ))}
          </div>

          {/* Arrow down */}
          <div className="w-px h-6 bg-border" />

          {/* Trust */}
          <div className="px-6 py-3 border-2 border-primary rounded-lg text-center">
            <p className="text-xs text-muted-foreground">Trust</p>
            <p className="font-semibold text-sm">Revocable Living Trust</p>
          </div>

          {/* Arrow down */}
          <div className="w-px h-6 bg-border" />

          {/* Beneficiaries */}
          <div className="flex flex-wrap gap-3 justify-center">
            {beneficiaries.map((b) => (
              <div
                key={b.id}
                className="px-4 py-2 bg-green-50 border border-green-200 rounded-lg text-center"
              >
                <p className="text-xs text-muted-foreground">Beneficiary</p>
                <p className="font-medium text-sm">{b.party_name}</p>
                {b.share_percent && (
                  <p className="text-xs text-muted-foreground">
                    {b.share_percent}% share
                  </p>
                )}
                {b.age_of_distribution && (
                  <p className="text-xs text-muted-foreground">
                    Full at age {b.age_of_distribution}
                  </p>
                )}
              </div>
            ))}
          </div>

          {beneficiaries.length === 0 && (
            <p className="text-sm text-muted-foreground">No beneficiaries added yet</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Asset Breakdown ────────────────────────────────────────────────────────

function AssetBreakdown({ assets }: { assets: Asset[] }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Asset Breakdown</CardTitle>
      </CardHeader>
      <CardContent>
        {assets.length === 0 ? (
          <p className="text-sm text-muted-foreground">No assets connected yet.</p>
        ) : (
          <div className="space-y-3">
            {assets.map((asset) => (
              <div
                key={asset.id}
                className="flex items-center justify-between p-3 rounded-lg border"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{
                      backgroundColor:
                        ASSET_COLORS[asset.asset_class] || "#94a3b8",
                    }}
                  />
                  <div>
                    <p className="font-medium text-sm">{asset.asset_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {ASSET_LABELS[asset.asset_class] || asset.asset_class}
                      {asset.asset_sub_class ? ` - ${asset.asset_sub_class}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="font-semibold text-sm">
                      {formatCurrency(asset.current_value || 0)}
                    </p>
                    <Badge
                      variant={
                        asset.ownership_status === "trust_titled"
                          ? "default"
                          : "secondary"
                      }
                      className="text-xs"
                    >
                      {asset.ownership_status === "trust_titled"
                        ? "Trust titled"
                        : "Personal"}
                    </Badge>
                  </div>
                  <Button variant="ghost" size="icon" className="h-8 w-8">
                    <Edit2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Projected Growth Chart ─────────────────────────────────────────────────

function ProjectedGrowthChart({ totalValue }: { totalValue: number }) {
  const projectionData = PROJECTION_YEARS.map((year) => ({
    year: `Year ${year}`,
    bear: Math.round(totalValue * Math.pow(1.05, year)),
    base: Math.round(totalValue * Math.pow(1.075, year)),
    bull: Math.round(totalValue * Math.pow(1.1, year)),
  }));

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Projected Growth</CardTitle>
        <CardDescription>
          Estimated trust value over time at different growth rates
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={projectionData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="year" fontSize={12} />
              <YAxis
                fontSize={12}
                tickFormatter={(v) => `$${(v / 1000000).toFixed(1)}M`}
              />
              <RechartsTooltip
                formatter={(value: number) => formatCurrency(value)}
              />
              <Legend />
              <Line
                type="monotone"
                dataKey="bear"
                stroke="#ef4444"
                name="5% Bear"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="base"
                stroke="#3b82f6"
                name="7.5% Base"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="bull"
                stroke="#10b981"
                name="10% Bull"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Documents Vault ────────────────────────────────────────────────────────

function DocumentsVault({ documents, trustId }: { documents: Document[]; trustId: string }) {
  const supabase = createClient();

  const handleDownload = async (doc: Document) => {
    const { data } = await supabase.storage
      .from("trust-documents")
      .createSignedUrl(doc.storage_path, 60);
    if (data?.signedUrl) {
      window.open(data.signedUrl, "_blank");
    }
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg flex items-center gap-2">
          <FileText className="h-5 w-5" />
          Documents Vault
        </CardTitle>
      </CardHeader>
      <CardContent>
        {documents.length === 0 ? (
          <p className="text-sm text-muted-foreground">No documents generated yet.</p>
        ) : (
          <div className="space-y-2">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between p-2.5 rounded-lg border"
              >
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-sm font-medium">{doc.file_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {doc.document_type} -{" "}
                      {new Date(doc.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDownload(doc)}
                >
                  <Download className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─── AI Trust Assistant ─────────────────────────────────────────────────────

function AIChatAssistant({ trustId }: { trustId: string }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || loading) return;

    const userMessage: ChatMessage = { role: "user", content: input };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [...messages, userMessage],
          trustId,
        }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.message || "I could not process that request." },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Sorry, something went wrong. Please try again." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 bg-primary text-white rounded-full p-4 shadow-lg hover:bg-primary/90 transition-colors z-50"
      >
        <MessageSquare className="h-6 w-6" />
      </button>
    );
  }

  return (
    <div className="fixed bottom-6 right-6 w-96 h-[500px] bg-white rounded-xl shadow-2xl border flex flex-col z-50">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b">
        <div>
          <h3 className="font-semibold text-sm">AI Trust Assistant</h3>
          <p className="text-xs text-muted-foreground">
            Ask questions about your trust
          </p>
        </div>
        <Button variant="ghost" size="icon" onClick={() => setOpen(false)}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && (
          <div className="text-center text-sm text-muted-foreground py-8">
            <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p>Ask me anything about your trust.</p>
            <p className="text-xs mt-1">
              e.g., &quot;What assets still need to be retitled?&quot;
            </p>
          </div>
        )}
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${
                msg.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted"
              }`}
            >
              {msg.content}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-muted rounded-lg px-3 py-2">
              <Loader2 className="h-4 w-4 animate-spin" />
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="p-3 border-t">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex gap-2"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type a message..."
            className="flex-1"
            disabled={loading}
          />
          <Button type="submit" size="icon" disabled={loading || !input.trim()}>
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}

// ─── Main Dashboard Page ────────────────────────────────────────────────────

export default function DashboardPage() {
  const supabase = createClient();
  const [trust, setTrust] = useState<Trust | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [parties, setParties] = useState<TrustParty[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadDashboard() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      // Load trust
      const { data: trustData } = await supabase
        .from("trusts")
        .select("id, legal_name, status")
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      if (!trustData) {
        setLoading(false);
        return;
      }
      setTrust(trustData);

      // Load assets, parties, documents in parallel
      const [assetsRes, partiesRes, docsRes] = await Promise.all([
        supabase
          .from("assets")
          .select("id, asset_name, asset_class, asset_sub_class, current_value, ownership_status, last_synced_at")
          .eq("trust_id", trustData.id)
          .order("current_value", { ascending: false }),
        supabase
          .from("trust_parties")
          .select("id, party_name, party_type, share_percent, age_of_distribution")
          .eq("trust_id", trustData.id),
        supabase
          .from("trust_documents")
          .select("id, document_type, file_name, storage_path, created_at")
          .eq("trust_id", trustData.id)
          .order("created_at", { ascending: false }),
      ]);

      setAssets(assetsRes.data || []);
      setParties(partiesRes.data || []);
      setDocuments(docsRes.data || []);
      setLoading(false);
    }

    loadDashboard();
  }, [supabase]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!trust) {
    return (
      <div className="text-center py-20">
        <h2 className="text-xl font-semibold">No trust found</h2>
        <p className="text-muted-foreground mt-2">
          Complete the questionnaire to create your trust.
        </p>
        <Button className="mt-4" asChild>
          <a href="/onboarding/questionnaire">Start Questionnaire</a>
        </Button>
      </div>
    );
  }

  const totalValue = assets.reduce((sum, a) => sum + (a.current_value || 0), 0);

  const statusLabel: Record<string, string> = {
    intake: "Intake",
    doc_generation: "Generating Documents",
    doc_review: "Document Review",
    payment: "Payment Required",
    asset_connection: "Connecting Assets",
    active: "Active",
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">{trust.legal_name}</h1>
          <Badge variant={trust.status === "active" ? "default" : "secondary"} className="mt-1">
            {statusLabel[trust.status] || trust.status}
          </Badge>
        </div>
        <Button variant="outline" size="icon">
          <Bell className="h-4 w-4" />
        </Button>
      </div>

      {/* Row 1: Asset Summary + Checklist */}
      <div className="grid lg:grid-cols-2 gap-6">
        <AssetSummaryCard assets={assets} />
        <TodoChecklist trust={trust} assets={assets} />
      </div>

      {/* Row 2: Family Tree */}
      <FamilyTree parties={parties} />

      {/* Row 3: Asset Breakdown */}
      <AssetBreakdown assets={assets} />

      {/* Row 4: Projected Growth */}
      {totalValue > 0 && <ProjectedGrowthChart totalValue={totalValue} />}

      {/* Row 5: Documents Vault */}
      <DocumentsVault documents={documents} trustId={trust.id} />

      {/* AI Chat Assistant */}
      <AIChatAssistant trustId={trust.id} />
    </div>
  );
}

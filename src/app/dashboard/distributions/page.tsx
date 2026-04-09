// @ts-nocheck
"use client";
import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, DollarSign, Plus } from "lucide-react";

interface DistributionRequest {
  id: string;
  amount: number;
  purpose: string | null;
  current_stage: string;
  final_status: string;
  approved_at: string | null;
  paid_at: string | null;
  created_at: string;
  trust_parties: { party_name: string } | null;
}

export default function DistributionsPage() {
  const [distributions, setDistributions] = useState<DistributionRequest[]>([]);
  const [assets, setAssets] = useState<any[]>([]);
  const [beneficiaries, setBeneficiaries] = useState<any[]>([]);
  const [trustId, setTrustId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({ assetId: "", beneficiaryId: "", amount: "", purpose: "" });
  const [submitting, setSubmitting] = useState(false);

  const supabase = createClient();

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: party } = await supabase
        .from("trust_parties")
        .select("trust_id")
        .eq("user_id", user.id)
        .eq("party_type", "grantor")
        .single();
      if (!party) return;

      setTrustId(party.trust_id);

      const [distRes, assetRes, beneRes] = await Promise.all([
        fetch(`/api/distributions?trustId=${party.trust_id}`).then((r) => r.json()),
        supabase.from("assets").select("id, title, asset_type, estimated_value").eq("trust_id", party.trust_id).eq("asset_type", "cash"),
        supabase.from("trust_parties").select("id, party_name").eq("trust_id", party.trust_id).eq("party_type", "beneficiary"),
      ]);

      setDistributions(Array.isArray(distRes) ? distRes : []);
      setAssets(assetRes.data || []);
      setBeneficiaries(beneRes.data || []);
      setLoading(false);
    }
    load();
  }, [supabase]);

  const handleSubmit = useCallback(async () => {
    if (!trustId || !formData.assetId || !formData.beneficiaryId || !formData.amount) return;
    setSubmitting(true);

    const res = await fetch("/api/distributions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        trustId,
        assetId: formData.assetId,
        beneficiaryPartyId: formData.beneficiaryId,
        amount: parseFloat(formData.amount),
        purpose: formData.purpose,
      }),
    });

    if (res.ok) {
      const fresh = await fetch(`/api/distributions?trustId=${trustId}`).then((r) => r.json());
      setDistributions(Array.isArray(fresh) ? fresh : []);
      setShowForm(false);
      setFormData({ assetId: "", beneficiaryId: "", amount: "", purpose: "" });
    }
    setSubmitting(false);
  }, [trustId, formData]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Distributions</h1>
        <Button onClick={() => setShowForm(!showForm)}>
          <Plus className="h-4 w-4 mr-2" />
          Request Distribution
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>New Distribution Request</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Source Account</Label>
              <select
                className="w-full border rounded-md p-2"
                value={formData.assetId}
                onChange={(e) => setFormData({ ...formData, assetId: e.target.value })}
              >
                <option value="">Select account</option>
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} (${a.estimated_value?.toLocaleString()})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label>Beneficiary</Label>
              <select
                className="w-full border rounded-md p-2"
                value={formData.beneficiaryId}
                onChange={(e) => setFormData({ ...formData, beneficiaryId: e.target.value })}
              >
                <option value="">Select beneficiary</option>
                {beneficiaries.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.party_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label>Amount</Label>
              <Input
                type="number"
                placeholder="0.00"
                value={formData.amount}
                onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Purpose</Label>
              <Input
                placeholder="e.g., College tuition, medical expenses"
                value={formData.purpose}
                onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
              />
            </div>
            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button onClick={handleSubmit} disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Submit Request"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4">
        {distributions.map((d) => (
          <Card key={d.id}>
            <CardContent className="flex items-center justify-between py-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <DollarSign className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="font-medium">${d.amount.toLocaleString()}</p>
                  <p className="text-sm text-muted-foreground">
                    {d.purpose || "General distribution"} &middot;{" "}
                    {new Date(d.created_at).toLocaleDateString()}
                  </p>
                </div>
              </div>
              <span
                className={`text-xs px-2 py-1 rounded-full font-medium ${
                  d.final_status === "approved"
                    ? "bg-green-100 text-green-700"
                    : d.final_status === "pending"
                    ? "bg-yellow-100 text-yellow-700"
                    : "bg-gray-100 text-gray-700"
                }`}
              >
                {d.final_status}
              </span>
            </CardContent>
          </Card>
        ))}
        {distributions.length === 0 && (
          <p className="text-center text-muted-foreground py-12">
            No distribution requests yet.
          </p>
        )}
      </div>
    </div>
  );
}

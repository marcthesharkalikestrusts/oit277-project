// @ts-nocheck
"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, Download, Upload, Loader2 } from "lucide-react";

interface Document {
  id: string;
  doc_type: string;
  title: string;
  storage_path: string | null;
  created_at: string;
}

export default function DocumentsVaultPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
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

      const { data } = await supabase
        .from("documents")
        .select("*")
        .eq("trust_id", party.trust_id)
        .order("created_at", { ascending: false });

      setDocuments(data || []);
      setLoading(false);
    }
    load();
  }, [supabase]);

  async function handleDownload(doc: Document) {
    if (!doc.storage_path) return;

    const { data } = await supabase.storage
      .from("trusts")
      .createSignedUrl(doc.storage_path, 60);

    if (data?.signedUrl) {
      window.open(data.signedUrl, "_blank");
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data: party } = await supabase
      .from("trust_parties")
      .select("trust_id")
      .eq("user_id", user.id)
      .eq("party_type", "grantor")
      .single();

    if (!party) return;

    const path = `trusts/${party.trust_id}/uploads/${Date.now()}-${file.name}`;
    await supabase.storage.from("trusts").upload(path, file);

    await supabase.from("documents").insert({
      trust_id: party.trust_id,
      doc_type: "financial_statement",
      title: file.name,
      storage_path: path,
      sensitivity_level: "standard",
    });

    // Refresh
    const { data } = await supabase
      .from("documents")
      .select("*")
      .eq("trust_id", party.trust_id)
      .order("created_at", { ascending: false });

    setDocuments(data || []);
  }

  const docTypeLabels: Record<string, string> = {
    revocable_trust: "Trust Agreement",
    certificate_of_trust: "Certificate of Trust",
    pour_over_will: "Pour-Over Will",
    power_of_attorney: "Power of Attorney",
    healthcare_directive: "Healthcare Directive",
    grant_deed: "Grant Deed",
    letter_of_wishes: "Letter of Wishes",
    financial_statement: "Financial Statement",
    id_document: "ID Document",
  };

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
        <h1 className="text-2xl font-bold">Documents Vault</h1>
        <label>
          <Button variant="outline" asChild>
            <span>
              <Upload className="h-4 w-4 mr-2" />
              Upload Document
            </span>
          </Button>
          <input type="file" className="hidden" onChange={handleUpload} />
        </label>
      </div>

      <div className="grid gap-4">
        {documents.map((doc) => (
          <Card key={doc.id}>
            <CardContent className="flex items-center justify-between py-4">
              <div className="flex items-center gap-3">
                <FileText className="h-5 w-5 text-primary" />
                <div>
                  <p className="font-medium">{doc.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {docTypeLabels[doc.doc_type] || doc.doc_type} &middot;{" "}
                    {new Date(doc.created_at).toLocaleDateString()}
                  </p>
                </div>
              </div>
              {doc.storage_path && (
                <Button variant="ghost" size="sm" onClick={() => handleDownload(doc)}>
                  <Download className="h-4 w-4" />
                </Button>
              )}
            </CardContent>
          </Card>
        ))}
        {documents.length === 0 && (
          <p className="text-center text-muted-foreground py-12">
            No documents yet. They&apos;ll appear here after your trust is generated.
          </p>
        )}
      </div>
    </div>
  );
}

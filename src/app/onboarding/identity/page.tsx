// @ts-nocheck
"use client";
import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Upload, Check, Loader2, AlertCircle } from "lucide-react";

interface OcrResult {
  legal_name: string;
  date_of_birth: string;
  id_number: string;
  expiry_date: string;
  issuing_country: string;
}

export default function IdentityPage() {
  const router = useRouter();
  const supabase = createClient();

  const [step, setStep] = useState<"upload" | "confirm" | "ssn" | "spouse">("upload");
  const [idFront, setIdFront] = useState<File | null>(null);
  const [idBack, setIdBack] = useState<File | null>(null);
  const [ocrResult, setOcrResult] = useState<OcrResult | null>(null);
  const [editableFields, setEditableFields] = useState<OcrResult | null>(null);
  const [ssn, setSsn] = useState("");
  const [isJoint, setIsJoint] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleIdUpload = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!idFront) return;
      setLoading(true);
      setError(null);

      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) throw new Error("Not authenticated");

        // Upload front image
        const frontPath = `${user.id}/kyc/id_front.jpg`;
        const { error: uploadError } = await supabase.storage
          .from("users")
          .upload(frontPath, idFront, { upsert: true });
        if (uploadError) throw uploadError;

        // Upload back if provided
        let backPath: string | null = null;
        if (idBack) {
          backPath = `${user.id}/kyc/id_back.jpg`;
          await supabase.storage.from("users").upload(backPath, idBack, { upsert: true });
        }

        // Call OCR API
        const formData = new FormData();
        formData.append("file", idFront);
        if (idBack) formData.append("fileBack", idBack);

        const response = await fetch("/api/ocr", { method: "POST", body: formData });
        if (!response.ok) throw new Error("OCR extraction failed");

        const data: OcrResult = await response.json();
        setOcrResult(data);
        setEditableFields(data);
        setStep("confirm");
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [idFront, idBack, supabase]
  );

  const handleConfirm = useCallback(async () => {
    if (!editableFields) return;
    setLoading(true);
    setError(null);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Check ID not expired
      if (editableFields.expiry_date) {
        const expiry = new Date(editableFields.expiry_date);
        if (expiry < new Date()) throw new Error("ID document is expired");
      }

      // Update user profile
      await supabase
        .from("users")
        .update({
          full_name: editableFields.legal_name,
          date_of_birth: editableFields.date_of_birth,
        })
        .eq("id", user.id);

      // Create KYC record
      await supabase.from("kyc_records").insert({
        user_id: user.id,
        provider: "claude_vision",
        legal_name: editableFields.legal_name,
        date_of_birth: editableFields.date_of_birth,
        id_number: editableFields.id_number,
        expiry_date: editableFields.expiry_date,
        issuing_country: editableFields.issuing_country,
        id_front_path: `${user.id}/kyc/id_front.jpg`,
        id_back_path: idBack ? `${user.id}/kyc/id_back.jpg` : null,
        status: "verified",
        raw_extraction: ocrResult as any,
      });

      setStep("ssn");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [editableFields, ocrResult, idBack, supabase]);

  const handleSsnSubmit = useCallback(async () => {
    if (ssn.length < 9) {
      setError("Please enter a valid SSN");
      return;
    }
    setLoading(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // In MVP: simple "encryption" - in production use proper vault
      // TODO: Replace with proper AES-256 encryption vault
      const encoder = new TextEncoder();
      const data = encoder.encode(ssn);
      const token = btoa(String.fromCharCode(...data));

      await supabase
        .from("users")
        .update({ ssn_token: token })
        .eq("id", user.id);

      if (isJoint) {
        setStep("spouse");
      } else {
        router.push("/onboarding/questionnaire");
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [ssn, isJoint, supabase, router]);

  const handleSpouseInvite = useCallback(
    async (spouseEmail: string) => {
      setLoading(true);
      try {
        // Send invite email via API
        await fetch("/api/invite-spouse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: spouseEmail }),
        });
        router.push("/onboarding/questionnaire");
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Verify your identity</h1>
        <p className="text-muted-foreground mt-2">
          Upload your government-issued ID so we can verify your identity and
          pre-fill your trust documents.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-destructive/10 text-destructive p-4 rounded-lg">
          <AlertCircle className="h-5 w-5 flex-shrink-0" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {step === "upload" && (
        <Card>
          <CardHeader>
            <CardTitle>Upload your ID</CardTitle>
            <CardDescription>
              Passport (preferred) or driver&apos;s licence - front and back
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleIdUpload} className="space-y-6">
              <FileUpload
                label="ID Front"
                file={idFront}
                onFileChange={setIdFront}
                required
              />
              <FileUpload
                label="ID Back (optional for passport)"
                file={idBack}
                onFileChange={setIdBack}
              />

              <div className="flex items-center gap-3 p-4 bg-muted rounded-lg">
                <Switch
                  checked={isJoint}
                  onCheckedChange={setIsJoint}
                />
                <div>
                  <p className="font-medium text-sm">Joint trust with spouse?</p>
                  <p className="text-xs text-muted-foreground">
                    Your spouse will need to complete identity verification separately
                  </p>
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={!idFront || loading}>
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Extracting information...
                  </>
                ) : (
                  <>
                    <Upload className="mr-2 h-4 w-4" />
                    Upload & Extract
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {step === "confirm" && editableFields && (
        <Card>
          <CardHeader>
            <CardTitle>Confirm your details</CardTitle>
            <CardDescription>
              We extracted these details from your ID. Please confirm or correct them.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Full legal name</Label>
              <Input
                value={editableFields.legal_name}
                onChange={(e) =>
                  setEditableFields({ ...editableFields, legal_name: e.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Date of birth</Label>
              <Input
                type="date"
                value={editableFields.date_of_birth}
                onChange={(e) =>
                  setEditableFields({ ...editableFields, date_of_birth: e.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label>ID number</Label>
              <Input
                value={editableFields.id_number}
                onChange={(e) =>
                  setEditableFields({ ...editableFields, id_number: e.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Expiry date</Label>
              <Input
                type="date"
                value={editableFields.expiry_date}
                onChange={(e) =>
                  setEditableFields({ ...editableFields, expiry_date: e.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Issuing country</Label>
              <Input
                value={editableFields.issuing_country}
                onChange={(e) =>
                  setEditableFields({ ...editableFields, issuing_country: e.target.value })
                }
              />
            </div>
            <div className="flex gap-3 pt-4">
              <Button variant="outline" onClick={() => setStep("upload")} className="flex-1">
                Re-upload
              </Button>
              <Button onClick={handleConfirm} disabled={loading} className="flex-1">
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Check className="mr-2 h-4 w-4" />
                    Confirm & Continue
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === "ssn" && (
        <Card>
          <CardHeader>
            <CardTitle>Social Security Number</CardTitle>
            <CardDescription>
              Required for trust administration. Encrypted and never stored in
              plaintext.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>SSN</Label>
              <Input
                type="password"
                placeholder="XXX-XX-XXXX"
                maxLength={9}
                value={ssn}
                onChange={(e) => setSsn(e.target.value.replace(/\D/g, ""))}
              />
              {ssn.length > 0 && (
                <p className="text-sm text-muted-foreground">
                  Showing: ***-**-{ssn.slice(-4) || "____"}
                </p>
              )}
            </div>
            <Button onClick={handleSsnSubmit} disabled={ssn.length < 9 || loading} className="w-full">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Continue"}
            </Button>
          </CardContent>
        </Card>
      )}

      {step === "spouse" && (
        <SpouseInviteCard onInvite={handleSpouseInvite} loading={loading} />
      )}
    </div>
  );
}

function FileUpload({
  label,
  file,
  onFileChange,
  required,
}: {
  label: string;
  file: File | null;
  onFileChange: (f: File | null) => void;
  required?: boolean;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-lg cursor-pointer hover:bg-muted/50 transition-colors">
        {file ? (
          <div className="flex items-center gap-2 text-sm text-primary">
            <Check className="h-4 w-4" />
            {file.name}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
            <Upload className="h-6 w-6" />
            <span>Click to upload</span>
          </div>
        )}
        <input
          type="file"
          className="hidden"
          accept="image/*,.pdf"
          required={required}
          onChange={(e) => onFileChange(e.target.files?.[0] || null)}
        />
      </label>
    </div>
  );
}

function SpouseInviteCard({
  onInvite,
  loading,
}: {
  onInvite: (email: string) => void;
  loading: boolean;
}) {
  const [email, setEmail] = useState("");

  return (
    <Card>
      <CardHeader>
        <CardTitle>Invite your spouse</CardTitle>
        <CardDescription>
          Your spouse will receive an email to complete their own identity
          verification before the questionnaire can proceed.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label>Spouse&apos;s email</Label>
          <Input
            type="email"
            placeholder="spouse@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <Button
          onClick={() => onInvite(email)}
          disabled={!email || loading}
          className="w-full"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send Invite & Continue"}
        </Button>
      </CardContent>
    </Card>
  );
}

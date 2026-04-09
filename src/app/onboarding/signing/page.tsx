// @ts-nocheck
"use client";
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Loader2,
  CheckCircle,
  PenTool,
  FileText,
  Shield,
  ArrowRight,
  FileSignature,
} from "lucide-react";

export default function SigningPage() {
  const router = useRouter();
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [signingUrl, setSigningUrl] = useState<string | null>(null);
  const [trustId, setTrustId] = useState<string | null>(null);
  const [trustName, setTrustName] = useState("");
  const [signed, setSigned] = useState(false);
  const [simulationMode, setSimulationMode] = useState(false);
  const [simulationStep, setSimulationStep] = useState(0);
  const [signingInProgress, setSigningInProgress] = useState(false);

  useEffect(() => {
    async function init() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          router.push("/login");
          return;
        }

        const { data: party } = await supabase
          .from("trust_parties")
          .select("trust_id")
          .eq("user_id", user.id)
          .eq("party_type", "grantor")
          .order("created_at", { ascending: false })
          .limit(1)
          .single();

        if (!party) {
          router.push("/onboarding/questionnaire");
          return;
        }

        setTrustId(party.trust_id);

        // Fetch trust name
        const { data: trust } = await supabase
          .from("trusts")
          .select("legal_name, status")
          .eq("id", party.trust_id)
          .single();

        if (trust) {
          setTrustName(trust.legal_name);
          // Check if already past signing
          if (trust.status === "paywall" || trust.status === "active") {
            setSigned(true);
            setLoading(false);
            return;
          }
        }

        // Check if already signed via packet
        const { data: packet } = await supabase
          .from("document_signing_packets")
          .select("status")
          .eq("trust_id", party.trust_id)
          .order("created_at", { ascending: false })
          .limit(1)
          .single();

        if (packet?.status === "completed") {
          setSigned(true);
          setLoading(false);
          return;
        }

        // Try to create DocuSign envelope
        try {
          const res = await fetch("/api/docusign/create-envelope", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ trustId: party.trust_id }),
          });

          const data = await res.json();

          if (data.signingUrl) {
            setSigningUrl(data.signingUrl);
          } else if (data.simulation || data.simulationMode) {
            setSimulationMode(true);
          }
        } catch {
          setSimulationMode(true);
        }
      } catch (err) {
        console.error("Signing init error:", err);
        setSimulationMode(true);
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [supabase, router]);

  // Listen for DocuSign iframe completion via postMessage
  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (
        event.data?.type === "docusign_complete" ||
        event.data?.event === "signing_complete"
      ) {
        handleDocuSignComplete();
      }
    }
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [trustId]);

  const handleDocuSignComplete = useCallback(async () => {
    if (!trustId) return;
    // The webhook will handle the DB update, but we transition the UI
    setSigned(true);
  }, [trustId]);

  const handleSimulatedSign = useCallback(async () => {
    if (!trustId) return;

    // Step through simulation
    if (simulationStep < 2) {
      setSimulationStep((prev) => prev + 1);
      return;
    }

    // Final step: complete signing
    setSigningInProgress(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      // Create signing packet
      await supabase.from("document_signing_packets").insert({
        trust_id: trustId,
        provider_name: "simulation",
        provider_packet_ref: `sim_${Date.now()}`,
        status: "completed",
        completed_at: new Date().toISOString(),
      });

      // Create signer record
      const { data: packet } = await supabase
        .from("document_signing_packets")
        .select("id")
        .eq("trust_id", trustId)
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      if (packet) {
        await supabase.from("document_signers").insert({
          packet_id: packet.id,
          user_id: user.id,
          signer_role: "grantor",
          signature_status: "signed",
          signed_at: new Date().toISOString(),
        });
      }

      // Update trust status to paywall
      await supabase
        .from("trusts")
        .update({ status: "paywall" })
        .eq("id", trustId);

      setSigned(true);
    } catch (err: any) {
      console.error("Signing error:", err);
      alert("Failed to complete signing. Please try again.");
    } finally {
      setSigningInProgress(false);
    }
  }, [trustId, simulationStep, supabase]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-muted-foreground">
          Preparing your documents for signing...
        </p>
      </div>
    );
  }

  if (signed) {
    return (
      <div className="max-w-md mx-auto text-center space-y-6">
        <div className="h-16 w-16 bg-green-100 rounded-full flex items-center justify-center mx-auto">
          <CheckCircle className="h-8 w-8 text-green-600" />
        </div>
        <h1 className="text-3xl font-bold">Documents Signed!</h1>
        <p className="text-muted-foreground">
          All documents have been successfully signed. Your trust is now
          officially executed.
        </p>
        <Button size="lg" onClick={() => router.push("/onboarding/paywall")}>
          Continue to Download
          <ArrowRight className="h-4 w-4 ml-2" />
        </Button>
      </div>
    );
  }

  // DocuSign iframe mode
  if (signingUrl) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Sign Your Trust Documents</h1>
            <p className="text-sm text-muted-foreground mt-1">{trustName}</p>
          </div>
          <p className="text-sm text-muted-foreground">Powered by DocuSign</p>
        </div>
        <Card>
          <CardContent className="p-0">
            <iframe
              src={signingUrl}
              className="w-full h-[700px] border-0 rounded-lg"
              title="DocuSign Signing"
            />
          </CardContent>
        </Card>
      </div>
    );
  }

  // Simulation mode
  if (simulationMode) {
    const steps = [
      {
        title: "Review Documents",
        description:
          "I confirm that I have reviewed the trust document and all ancillary documents, and understand their terms and provisions.",
      },
      {
        title: "Confirm Identity",
        description:
          "I confirm that I am the grantor named in this trust document and am signing of my own free will, without undue influence or duress.",
      },
      {
        title: "Apply Signature",
        description:
          "Click below to apply your electronic signature to all trust documents.",
      },
    ];

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Sign Your Trust Documents</h1>
          <p className="text-muted-foreground mt-2">{trustName}</p>
        </div>

        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="py-3 px-4 flex items-center gap-2 text-sm text-amber-800">
            <Shield className="h-4 w-4 flex-shrink-0" />
            DocuSign is not configured. Using simulation mode for development.
          </CardContent>
        </Card>

        {/* Step progress */}
        <div className="flex items-center justify-center gap-2">
          {steps.map((step, i) => (
            <div key={i} className="flex items-center gap-2">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${
                  i < simulationStep
                    ? "bg-green-600 text-white"
                    : i === simulationStep
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {i < simulationStep ? (
                  <CheckCircle className="h-4 w-4" />
                ) : (
                  i + 1
                )}
              </div>
              {i < steps.length - 1 && (
                <div
                  className={`w-12 h-0.5 ${
                    i < simulationStep ? "bg-green-600" : "bg-muted"
                  }`}
                />
              )}
            </div>
          ))}
        </div>

        {/* Current step card */}
        <Card className="border-2">
          <CardContent className="p-8">
            <div className="flex items-start gap-4">
              <div className="bg-primary/10 rounded-full p-3 flex-shrink-0">
                {simulationStep === 2 ? (
                  <PenTool className="h-6 w-6 text-primary" />
                ) : (
                  <FileSignature className="h-6 w-6 text-primary" />
                )}
              </div>
              <div className="flex-1">
                <h2 className="text-xl font-semibold mb-2">
                  Step {simulationStep + 1}: {steps[simulationStep].title}
                </h2>
                <p className="text-muted-foreground mb-6">
                  {steps[simulationStep].description}
                </p>

                {/* Document list on first step */}
                {simulationStep === 0 && (
                  <div className="space-y-2 mb-6">
                    {[
                      "Revocable Living Trust Agreement",
                      "Certificate of Trust",
                      "Pour-Over Will",
                      "Durable Power of Attorney",
                      "Advance Healthcare Directive",
                    ].map((doc) => (
                      <div
                        key={doc}
                        className="flex items-center gap-3 p-3 rounded-lg border"
                      >
                        <FileText className="h-4 w-4 text-primary" />
                        <span className="text-sm">{doc}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Signature block on final step */}
                {simulationStep === 2 && (
                  <div className="mb-6 p-6 border-2 border-dashed rounded-lg text-center bg-muted/50">
                    <PenTool className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                    <p className="text-sm text-muted-foreground">
                      Your electronic signature will be applied here
                    </p>
                    <p className="text-lg font-serif italic mt-2 text-primary">
                      /s/ Electronic Signature
                    </p>
                  </div>
                )}

                <Button
                  size="lg"
                  onClick={handleSimulatedSign}
                  disabled={signingInProgress}
                >
                  {signingInProgress ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Signing...
                    </>
                  ) : simulationStep < 2 ? (
                    <>
                      Confirm & Continue
                      <ArrowRight className="h-4 w-4 ml-2" />
                    </>
                  ) : (
                    <>
                      <PenTool className="h-4 w-4 mr-2" />
                      Sign All Documents
                    </>
                  )}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-start gap-3 p-4 bg-blue-50 rounded-lg text-sm">
          <Shield className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-blue-800">Secure Signing</p>
            <p className="text-blue-700 mt-1">
              Electronic signatures are legally binding under the California
              Uniform Electronic Transactions Act (UETA) and the federal ESIGN
              Act.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Fallback: no signing method available
  return (
    <div className="text-center py-12 space-y-4">
      <p className="text-muted-foreground">
        Unable to initialize signing session. Please try again.
      </p>
      <Button variant="outline" onClick={() => window.location.reload()}>
        Retry
      </Button>
    </div>
  );
}

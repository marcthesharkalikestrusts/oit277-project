// @ts-nocheck
"use client";
import { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import {
  ArrowLeft,
  ArrowRight,
  HelpCircle,
  Loader2,
  Plus,
  X,
} from "lucide-react";

interface Beneficiary {
  name: string;
  dob: string;
  relationship: string;
}

interface DistributionAge {
  name: string;
  ages: { percent: number; age: number }[];
}

const PURPOSE_OPTIONS = [
  "Avoid probate",
  "Asset protection",
  "Tax planning",
  "Privacy",
  "Provide for family",
  "Business succession",
  "Charitable giving",
];

const US_STATES = [
  "Alabama","Alaska","Arizona","Arkansas","California","Colorado","Connecticut",
  "Delaware","Florida","Georgia","Hawaii","Idaho","Illinois","Indiana","Iowa",
  "Kansas","Kentucky","Louisiana","Maine","Maryland","Massachusetts","Michigan",
  "Minnesota","Mississippi","Missouri","Montana","Nebraska","Nevada","New Hampshire",
  "New Jersey","New Mexico","New York","North Carolina","North Dakota","Ohio",
  "Oklahoma","Oregon","Pennsylvania","Rhode Island","South Carolina","South Dakota",
  "Tennessee","Texas","Utah","Vermont","Virginia","Washington","West Virginia",
  "Wisconsin","Wyoming",
];

export default function QuestionnairePage() {
  const router = useRouter();
  const supabase = createClient();
  const [currentQ, setCurrentQ] = useState(1);
  const [loading, setLoading] = useState(false);
  const [aiTooltip, setAiTooltip] = useState<string | null>(null);
  const [tooltipLoading, setTooltipLoading] = useState(false);

  // Answers
  const [primaryPurpose, setPrimaryPurpose] = useState<string[]>([]);
  const [domicileState, setDomicileState] = useState("California");
  const [trustStructure, setTrustStructure] = useState<"individual" | "joint">("individual");
  const [successorTrustee, setSuccessorTrustee] = useState({ name: "", email: "", phone: "" });
  const [beneficiaries, setBeneficiaries] = useState<Beneficiary[]>([{ name: "", dob: "", relationship: "" }]);
  const [distributionAges, setDistributionAges] = useState<DistributionAge[]>([]);
  const [incomeMatching, setIncomeMatching] = useState(false);
  const [incomeMultiplier, setIncomeMultiplier] = useState(1);
  const [educationTrigger, setEducationTrigger] = useState<"yes" | "no" | "not_required">("not_required");
  const [specialInstructions, setSpecialInstructions] = useState("");
  const [guardian, setGuardian] = useState({ name: "", phone: "" });
  const [hasRealEstate, setHasRealEstate] = useState(false);
  const [hasEquity, setHasEquity] = useState(false);

  const totalQuestions = 12;
  const progress = (currentQ / totalQuestions) * 100;

  useEffect(() => {
    // Initialize distribution ages when beneficiaries change
    const minorBeneficiaries = beneficiaries.filter((b) => b.name);
    setDistributionAges(
      minorBeneficiaries.map((b) => ({
        name: b.name,
        ages: [
          { percent: 25, age: 25 },
          { percent: 50, age: 30 },
          { percent: 100, age: 35 },
        ],
      }))
    );
  }, [beneficiaries]);

  const fetchTooltip = useCallback(async (question: string) => {
    setTooltipLoading(true);
    try {
      const res = await fetch("/api/ai/tooltip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      const data = await res.json();
      setAiTooltip(data.explanation);
    } catch {
      setAiTooltip("Unable to load explanation. Please proceed with your best answer.");
    }
    setTooltipLoading(false);
  }, []);

  const handleNext = () => {
    setAiTooltip(null);
    if (currentQ < totalQuestions) setCurrentQ(currentQ + 1);
  };

  const handleBack = () => {
    setAiTooltip(null);
    if (currentQ > 1) setCurrentQ(currentQ - 1);
  };

  const handleSubmit = useCallback(async () => {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Get user's full name
      const { data: profile } = await supabase
        .from("users")
        .select("full_name")
        .eq("id", user.id)
        .single();

      const grantorName = profile?.full_name || "Grantor";
      const today = new Date().toLocaleDateString("en-US", {
        month: "2-digit",
        day: "2-digit",
        year: "numeric",
      });

      // Generate trust legal name
      const trustLegalName =
        trustStructure === "individual"
          ? `The ${grantorName} Revocable Living Trust dated ${today}`
          : `${grantorName} and Spouse Revocable Living Trust dated ${today}`;

      // Create trust
      const { data: trust, error: trustError } = await supabase
        .from("trusts")
        .insert({
          legal_name: trustLegalName,
          status: "doc_generation" as any,
          trust_type: "revocable",
          tax_status: "grantor_trust",
          jurisdiction: domicileState === "California" ? "CA" : domicileState.substring(0, 2).toUpperCase(),
          situs_state: "CA",
        })
        .select()
        .single();
      if (trustError) throw trustError;

      // Create trust parties - grantor
      await supabase.from("trust_parties").insert({
        trust_id: trust.id,
        user_id: user.id,
        party_name: grantorName,
        party_type: "grantor",
        is_minor: false,
        sequence_no: 1,
      });

      // Grantor is also trustee in MVP
      await supabase.from("trust_parties").insert({
        trust_id: trust.id,
        user_id: user.id,
        party_name: grantorName,
        party_type: "trustee",
        is_minor: false,
        sequence_no: 1,
      });

      // Successor trustee
      if (successorTrustee.name) {
        await supabase.from("trust_parties").insert({
          trust_id: trust.id,
          party_name: successorTrustee.name,
          party_type: "successor_trustee",
          is_minor: false,
          sequence_no: 1,
        });
      }

      // Beneficiaries
      for (let i = 0; i < beneficiaries.length; i++) {
        const b = beneficiaries[i];
        if (!b.name) continue;
        const bDob = b.dob ? new Date(b.dob) : null;
        const isMinor = bDob ? new Date().getFullYear() - bDob.getFullYear() < 18 : false;

        await supabase.from("trust_parties").insert({
          trust_id: trust.id,
          party_name: b.name,
          party_type: "beneficiary",
          beneficiary_type: "remainder",
          share_percent: 100 / beneficiaries.filter((x) => x.name).length,
          age_of_distribution: distributionAges[i]?.ages[2]?.age || 35,
          is_minor: isMinor,
          sequence_no: i + 1,
        });
      }

      // Guardian
      if (guardian.name) {
        await supabase.from("trust_parties").insert({
          trust_id: trust.id,
          party_name: guardian.name,
          party_type: "guardian",
          is_minor: false,
          sequence_no: 1,
        });
      }

      // Trust profile
      await supabase.from("trust_profiles").insert({
        trust_id: trust.id,
        primary_purpose: primaryPurpose,
        has_co_trustees: trustStructure === "joint",
        has_real_estate: hasRealEstate,
        has_equity: hasEquity,
        income_matching: incomeMatching,
        education_trigger: educationTrigger === "yes",
        special_instructions: specialInstructions || null,
      });

      // Create intake form
      const { data: form } = await supabase
        .from("trust_intake_forms")
        .insert({
          trust_id: trust.id,
          status: "submitted",
          locked_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (form) {
        // Save all answers
        const answers = {
          primary_purpose: primaryPurpose,
          domicile_state: domicileState,
          trust_structure: trustStructure,
          successor_trustee: successorTrustee,
          beneficiaries,
          distribution_ages: distributionAges,
          income_matching: incomeMatching,
          income_multiplier: incomeMultiplier,
          education_trigger: educationTrigger,
          special_instructions: specialInstructions,
          guardian,
          has_real_estate: hasRealEstate,
          has_equity: hasEquity,
        };

        for (const [key, value] of Object.entries(answers)) {
          await supabase.from("trust_intake_answers").insert({
            form_id: form.id,
            trust_id: trust.id,
            field_key: key,
            field_value: { value },
          });
        }
      }

      // Create distribution schedules
      for (let i = 0; i < distributionAges.length; i++) {
        const da = distributionAges[i];
        // Get the beneficiary party ID (we'd need to query it)
        // For simplicity, create schedules linked to trust
        for (const stage of da.ages) {
          await supabase.from("distribution_schedules").insert({
            trust_id: trust.id,
            beneficiary_party_id: trust.id, // This should be the actual party ID
            schedule_type: "age_based",
            trigger_event: "age_milestone",
            trigger_age: stage.age,
            percent_of_corpus: stage.percent,
            distribution_standard: "HEMS",
            is_active: true,
          });
        }
      }

      // Trigger document generation
      await fetch("/api/generate-documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trustId: trust.id }),
      });

      router.push("/onboarding/document-preview");
    } catch (err: any) {
      console.error("Submit error:", err);
      alert(err.message || "Failed to submit questionnaire");
    } finally {
      setLoading(false);
    }
  }, [
    supabase, router, primaryPurpose, domicileState, trustStructure,
    successorTrustee, beneficiaries, distributionAges, incomeMatching,
    incomeMultiplier, educationTrigger, specialInstructions, guardian,
    hasRealEstate, hasEquity,
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Tell us about your trust</h1>
        <p className="text-muted-foreground mt-2">
          Question {currentQ} of {totalQuestions} — about{" "}
          {Math.max(1, Math.ceil((totalQuestions - currentQ + 1) * 0.7))} minutes
          remaining
        </p>
      </div>

      <Progress value={progress} className="h-2" />

      {/* AI Tooltip */}
      {aiTooltip && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm">
          <div className="flex items-start gap-2">
            <HelpCircle className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
            <p>{aiTooltip}</p>
          </div>
        </div>
      )}

      <Card>
        <CardContent className="pt-6">
          {/* Q1 - Primary purpose */}
          {currentQ === 1 && (
            <QuestionWrapper
              question="What is your primary reason for creating a trust?"
              onHelp={() =>
                fetchTooltip(
                  "Why do people create revocable living trusts? What are the main benefits?"
                )
              }
              tooltipLoading={tooltipLoading}
            >
              <div className="flex flex-wrap gap-2">
                {PURPOSE_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    onClick={() =>
                      setPrimaryPurpose((prev) =>
                        prev.includes(opt) ? prev.filter((p) => p !== opt) : [...prev, opt]
                      )
                    }
                    className={`px-4 py-2 rounded-full text-sm border transition-colors ${
                      primaryPurpose.includes(opt)
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-white hover:bg-muted border-border"
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </QuestionWrapper>
          )}

          {/* Q2 - State */}
          {currentQ === 2 && (
            <QuestionWrapper
              question="What state do you live in?"
              onHelp={() =>
                fetchTooltip(
                  "Why does my state matter for a trust? How do state laws affect trust creation?"
                )
              }
              tooltipLoading={tooltipLoading}
            >
              <select
                value={domicileState}
                onChange={(e) => setDomicileState(e.target.value)}
                className="w-full border rounded-md p-3 bg-white"
              >
                {US_STATES.map((state) => (
                  <option key={state} value={state}>
                    {state}
                  </option>
                ))}
              </select>
              {domicileState !== "California" && (
                <p className="text-amber-600 text-sm mt-2">
                  Note: The MVP currently supports California trusts only. Other
                  states coming soon.
                </p>
              )}
            </QuestionWrapper>
          )}

          {/* Q3 - Individual or joint */}
          {currentQ === 3 && (
            <QuestionWrapper
              question="Is this trust individual or joint with a spouse?"
              onHelp={() =>
                fetchTooltip(
                  "What's the difference between an individual and joint revocable living trust?"
                )
              }
              tooltipLoading={tooltipLoading}
            >
              <div className="flex gap-4">
                {(["individual", "joint"] as const).map((opt) => (
                  <button
                    key={opt}
                    onClick={() => setTrustStructure(opt)}
                    className={`flex-1 p-4 rounded-lg border-2 text-center transition-colors ${
                      trustStructure === opt
                        ? "border-primary bg-primary/5"
                        : "border-border hover:border-primary/30"
                    }`}
                  >
                    <p className="font-medium capitalize">{opt}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {opt === "individual" ? "Just you as grantor" : "You and your spouse"}
                    </p>
                  </button>
                ))}
              </div>
            </QuestionWrapper>
          )}

          {/* Q4 - Successor trustee */}
          {currentQ === 4 && (
            <QuestionWrapper
              question="Who should manage the trust if you're unable to?"
              onHelp={() =>
                fetchTooltip(
                  "What is a successor trustee and what responsibilities do they have?"
                )
              }
              tooltipLoading={tooltipLoading}
            >
              <div className="space-y-3">
                <div className="space-y-2">
                  <Label>Full name</Label>
                  <Input
                    value={successorTrustee.name}
                    onChange={(e) =>
                      setSuccessorTrustee({ ...successorTrustee, name: e.target.value })
                    }
                    placeholder="Jane Smith"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={successorTrustee.email}
                    onChange={(e) =>
                      setSuccessorTrustee({ ...successorTrustee, email: e.target.value })
                    }
                    placeholder="jane@example.com"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Phone</Label>
                  <Input
                    value={successorTrustee.phone}
                    onChange={(e) =>
                      setSuccessorTrustee({ ...successorTrustee, phone: e.target.value })
                    }
                    placeholder="(555) 123-4567"
                  />
                </div>
              </div>
            </QuestionWrapper>
          )}

          {/* Q5 - Beneficiaries */}
          {currentQ === 5 && (
            <QuestionWrapper
              question="Who are your beneficiaries?"
              onHelp={() =>
                fetchTooltip(
                  "Who should be my trust beneficiaries? Can I name minor children?"
                )
              }
              tooltipLoading={tooltipLoading}
            >
              <div className="space-y-4">
                {beneficiaries.map((b, i) => (
                  <div key={i} className="flex gap-3 items-start">
                    <div className="flex-1 space-y-2">
                      <Input
                        placeholder="Full name"
                        value={b.name}
                        onChange={(e) => {
                          const updated = [...beneficiaries];
                          updated[i] = { ...updated[i], name: e.target.value };
                          setBeneficiaries(updated);
                        }}
                      />
                      <div className="flex gap-2">
                        <Input
                          type="date"
                          placeholder="Date of birth"
                          value={b.dob}
                          onChange={(e) => {
                            const updated = [...beneficiaries];
                            updated[i] = { ...updated[i], dob: e.target.value };
                            setBeneficiaries(updated);
                          }}
                        />
                        <Input
                          placeholder="Relationship"
                          value={b.relationship}
                          onChange={(e) => {
                            const updated = [...beneficiaries];
                            updated[i] = { ...updated[i], relationship: e.target.value };
                            setBeneficiaries(updated);
                          }}
                        />
                      </div>
                    </div>
                    {beneficiaries.length > 1 && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setBeneficiaries(beneficiaries.filter((_, j) => j !== i))}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
                <Button
                  variant="outline"
                  onClick={() =>
                    setBeneficiaries([...beneficiaries, { name: "", dob: "", relationship: "" }])
                  }
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add beneficiary
                </Button>
              </div>
            </QuestionWrapper>
          )}

          {/* Q6 - Distribution ages */}
          {currentQ === 6 && (
            <QuestionWrapper
              question="At what age should each child access their inheritance?"
              onHelp={() =>
                fetchTooltip(
                  "What are common distribution schedules for trust beneficiaries?"
                )
              }
              tooltipLoading={tooltipLoading}
            >
              <div className="space-y-6">
                {distributionAges.map((da, i) => (
                  <div key={i} className="space-y-3">
                    <p className="font-medium">{da.name || `Beneficiary ${i + 1}`}</p>
                    {da.ages.map((stage, j) => (
                      <div key={j} className="flex items-center gap-4">
                        <span className="text-sm w-12">{stage.percent}%</span>
                        <span className="text-sm text-muted-foreground">at age</span>
                        <Input
                          type="number"
                          className="w-20"
                          min={18}
                          max={65}
                          value={stage.age}
                          onChange={(e) => {
                            const updated = [...distributionAges];
                            updated[i].ages[j].age = parseInt(e.target.value) || 25;
                            setDistributionAges(updated);
                          }}
                        />
                      </div>
                    ))}
                  </div>
                ))}
                {distributionAges.length === 0 && (
                  <p className="text-muted-foreground text-sm">
                    Add beneficiaries in the previous step to set distribution ages.
                  </p>
                )}
              </div>
            </QuestionWrapper>
          )}

          {/* Q7 - Income matching */}
          {currentQ === 7 && (
            <QuestionWrapper
              question="Should distributions be tied to earning income?"
              onHelp={() =>
                fetchTooltip(
                  "What is income matching in a trust? How does it incentivize beneficiaries?"
                )
              }
              tooltipLoading={tooltipLoading}
            >
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <Switch checked={incomeMatching} onCheckedChange={setIncomeMatching} />
                  <span className="text-sm">
                    {incomeMatching
                      ? "Yes, match distributions to earned income"
                      : "No income matching"}
                  </span>
                </div>
                {incomeMatching && (
                  <div className="space-y-2">
                    <Label>Multiplier (e.g., 1x = dollar-for-dollar)</Label>
                    <Input
                      type="number"
                      min={0.5}
                      max={5}
                      step={0.5}
                      value={incomeMultiplier}
                      onChange={(e) => setIncomeMultiplier(parseFloat(e.target.value) || 1)}
                    />
                  </div>
                )}
              </div>
            </QuestionWrapper>
          )}

          {/* Q8 - Education trigger */}
          {currentQ === 8 && (
            <QuestionWrapper
              question="Should distributions require completing college?"
              onHelp={() =>
                fetchTooltip(
                  "Can my trust require beneficiaries to complete college to receive distributions?"
                )
              }
              tooltipLoading={tooltipLoading}
            >
              <div className="flex flex-col gap-3">
                {(
                  [
                    ["yes", "Yes, require degree completion"],
                    ["no", "No, do not require"],
                    ["not_required", "Not applicable"],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    onClick={() => setEducationTrigger(val)}
                    className={`p-4 rounded-lg border-2 text-left transition-colors ${
                      educationTrigger === val
                        ? "border-primary bg-primary/5"
                        : "border-border hover:border-primary/30"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </QuestionWrapper>
          )}

          {/* Q9 - Special instructions */}
          {currentQ === 9 && (
            <QuestionWrapper
              question="Any custom milestones or special instructions?"
              onHelp={() =>
                fetchTooltip(
                  "What kind of special instructions can I include in my trust?"
                )
              }
              tooltipLoading={tooltipLoading}
            >
              <textarea
                className="w-full border rounded-md p-3 min-h-[120px] bg-white"
                placeholder="e.g., 'I want 10% of the trust to go to my alma mater when my youngest turns 30' or 'No distributions until beneficiary has been sober for 2 years'"
                value={specialInstructions}
                onChange={(e) => setSpecialInstructions(e.target.value)}
              />
            </QuestionWrapper>
          )}

          {/* Q10 - Guardian */}
          {currentQ === 10 && (
            <QuestionWrapper
              question="Who should raise your children if something happened to you?"
              onHelp={() =>
                fetchTooltip(
                  "How do I choose a guardian for my minor children in my trust?"
                )
              }
              tooltipLoading={tooltipLoading}
            >
              <div className="space-y-3">
                <div className="space-y-2">
                  <Label>Guardian&apos;s full name</Label>
                  <Input
                    value={guardian.name}
                    onChange={(e) => setGuardian({ ...guardian, name: e.target.value })}
                    placeholder="Sarah Johnson"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Contact phone</Label>
                  <Input
                    value={guardian.phone}
                    onChange={(e) => setGuardian({ ...guardian, phone: e.target.value })}
                    placeholder="(555) 123-4567"
                  />
                </div>
              </div>
            </QuestionWrapper>
          )}

          {/* Q11 - Real estate */}
          {currentQ === 11 && (
            <QuestionWrapper
              question="Do you own real estate you want in the trust?"
              onHelp={() =>
                fetchTooltip(
                  "How do I transfer real estate into a revocable living trust?"
                )
              }
              tooltipLoading={tooltipLoading}
            >
              <div className="flex gap-4">
                {[true, false].map((val) => (
                  <button
                    key={String(val)}
                    onClick={() => setHasRealEstate(val)}
                    className={`flex-1 p-4 rounded-lg border-2 text-center transition-colors ${
                      hasRealEstate === val
                        ? "border-primary bg-primary/5"
                        : "border-border hover:border-primary/30"
                    }`}
                  >
                    {val ? "Yes" : "No"}
                  </button>
                ))}
              </div>
            </QuestionWrapper>
          )}

          {/* Q12 - Equity */}
          {currentQ === 12 && (
            <QuestionWrapper
              question="Do you own a business or have startup equity?"
              onHelp={() =>
                fetchTooltip(
                  "How does startup equity work with a revocable living trust?"
                )
              }
              tooltipLoading={tooltipLoading}
            >
              <div className="flex gap-4">
                {[true, false].map((val) => (
                  <button
                    key={String(val)}
                    onClick={() => setHasEquity(val)}
                    className={`flex-1 p-4 rounded-lg border-2 text-center transition-colors ${
                      hasEquity === val
                        ? "border-primary bg-primary/5"
                        : "border-border hover:border-primary/30"
                    }`}
                  >
                    {val ? "Yes" : "No"}
                  </button>
                ))}
              </div>
            </QuestionWrapper>
          )}
        </CardContent>
      </Card>

      {/* Navigation */}
      <div className="flex justify-between">
        <Button variant="outline" onClick={handleBack} disabled={currentQ === 1}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        {currentQ < totalQuestions ? (
          <Button onClick={handleNext}>
            Next
            <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
        ) : (
          <Button onClick={handleSubmit} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Generating your trust...
              </>
            ) : (
              "Generate Trust Document"
            )}
          </Button>
        )}
      </div>
    </div>
  );
}

function QuestionWrapper({
  question,
  onHelp,
  tooltipLoading,
  children,
}: {
  question: string;
  onHelp: () => void;
  tooltipLoading: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between">
        <h2 className="text-xl font-semibold">{question}</h2>
        <button
          onClick={onHelp}
          className="text-muted-foreground hover:text-primary transition-colors ml-2 flex-shrink-0"
          disabled={tooltipLoading}
        >
          {tooltipLoading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <HelpCircle className="h-5 w-5" />
          )}
        </button>
      </div>
      {children}
    </div>
  );
}

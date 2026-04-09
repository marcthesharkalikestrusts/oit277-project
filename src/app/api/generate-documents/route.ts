// @ts-nocheck
import { NextResponse, type NextRequest } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import Anthropic from "@anthropic-ai/sdk";
import Handlebars from "handlebars";

function getAnthropic() {
  return new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY || process.env.NEXT_PUBLIC_ANTHROPIC_API_KEY || 'placeholder',
  });
}

function evaluateCondition(
  expression: string | null,
  context: Record<string, any>
): boolean {
  if (!expression || expression.trim() === "" || expression.trim() === "true") {
    return true;
  }
  try {
    const fn = new Function(...Object.keys(context), `return (${expression});`);
    return !!fn(...Object.values(context));
  } catch {
    return false;
  }
}

function buildMergeContext(
  intakeAnswers: any[],
  trust: any,
  parties: any[]
): Record<string, any> {
  const context: Record<string, any> = {
    trust_legal_name: trust.legal_name || "",
    execution_date: new Date().toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }),
    jurisdiction: trust.jurisdiction || "CA",
    situs_state: trust.situs_state || "California",
    governing_state: "California",
  };

  const grantor = parties.find((p) => p.party_type === "grantor");
  context.grantor_1_full_name = grantor?.party_name || "Grantor";

  const trustee = parties.find((p) => p.party_type === "trustee");
  context.trustee_1_full_name = trustee?.party_name || context.grantor_1_full_name;

  const successor = parties.find((p) => p.party_type === "successor_trustee");
  context.successor_trustee_name = successor?.party_name || "[Successor Trustee]";

  const coTrustee = parties.find((p) => p.party_type === "co_trustee");
  context.co_trustee_name = coTrustee?.party_name || "";

  const guardian = parties.find((p) => p.party_type === "guardian");
  context.guardian_name = guardian?.party_name || "";

  const beneficiaries = parties.filter((p) => p.party_type === "beneficiary");
  context.beneficiaries = beneficiaries;
  context.beneficiary_count = beneficiaries.length;
  beneficiaries.forEach((b, i) => {
    context[`beneficiary_${i + 1}_name`] = b.party_name;
    context[`beneficiary_${i + 1}_share`] = b.share_percent || 0;
    context[`beneficiary_${i + 1}_distribution_age`] = b.age_of_distribution || 35;
  });

  for (const answer of intakeAnswers) {
    const val = answer.field_value?.value ?? answer.field_value;
    context[answer.field_key] = val;
  }

  context.has_co_trustees = context.trust_structure === "joint";
  context.has_real_estate = context.has_real_estate === true || context.has_real_estate === "yes";
  context.has_equity = context.has_equity === true || context.has_equity === "yes";
  context.income_matching = context.income_matching === true;
  context.education_trigger = context.education_trigger === "yes" || context.education_trigger === true;
  context.has_special_instructions = !!context.special_instructions && context.special_instructions.trim().length > 0;
  context.income_multiplier = context.income_multiplier || 1;

  return context;
}

export async function POST(request: NextRequest) {
  const supabase = createServiceRoleClient();

  try {
    const { trustId } = await request.json();
    if (!trustId) {
      return NextResponse.json({ error: "trustId is required" }, { status: 400 });
    }

    // 1. Fetch trust and parties
    const { data: trust, error: trustError } = await supabase
      .from("trusts")
      .select("*")
      .eq("id", trustId)
      .single();

    if (trustError || !trust) {
      return NextResponse.json({ error: "Trust not found" }, { status: 404 });
    }

    const { data: parties } = await supabase
      .from("trust_parties")
      .select("*")
      .eq("trust_id", trustId);

    // 2. Fetch intake answers
    const { data: answers } = await supabase
      .from("trust_intake_answers")
      .select("field_key, field_value")
      .eq("trust_id", trustId);

    // 3. Fetch template clauses (using correct column names)
    const { data: templateClauses, error: clauseError } = await supabase
      .from("template_clauses")
      .select("*")
      .eq("doc_type", "revocable_trust")
      .eq("jurisdiction", "CA")
      .eq("status", "active")
      .order("sort_order", { ascending: true });

    if (clauseError || !templateClauses?.length) {
      console.error("Template clause error:", clauseError);
      return NextResponse.json(
        { error: "No template clauses found. Please seed templates first." },
        { status: 500 }
      );
    }

    // 4. Build merge context
    const mergeContext = buildMergeContext(answers || [], trust, parties || []);

    // 5. Evaluate conditions and render clauses
    const renderedClauses: { clause: any; renderedBody: string }[] = [];

    for (const clause of templateClauses) {
      const included = evaluateCondition(clause.condition_expression, mergeContext);
      if (!included) continue;

      let renderedBody = "";
      try {
        const template = Handlebars.compile(clause.body_template);
        renderedBody = template(mergeContext);
      } catch {
        renderedBody = clause.body_template;
      }

      renderedClauses.push({ clause, renderedBody });
    }

    // 6. Assemble full document text
    const fullDocumentText = renderedClauses
      .map((c, i) => `ARTICLE ${toRoman(i + 1)}: ${c.clause.title.toUpperCase()}\n\n${c.renderedBody}`)
      .join("\n\n---\n\n");

    // 7. Create generated_documents row (using correct column names)
    const { data: generatedDoc, error: docError } = await supabase
      .from("generated_documents")
      .insert({
        trust_id: trustId,
        doc_type: "revocable_trust",
        version_number: 1,
        status: "draft",
        rendered_content: fullDocumentText,
        generation_input_snapshot: {
          clauses: templateClauses.map((c: any) => c.id),
          merge_context: mergeContext,
          generated_at: new Date().toISOString(),
        },
      })
      .select()
      .single();

    if (docError || !generatedDoc) {
      console.error("Failed to create generated document:", docError);
      return NextResponse.json({ error: "Failed to create document" }, { status: 500 });
    }

    // 8. Create clause rows and generate explanations (using correct column names)
    for (let i = 0; i < renderedClauses.length; i++) {
      const { clause, renderedBody } = renderedClauses[i];

      // Generate plain English explanation via Claude
      let explanation = "Explanation being generated...";
      try {
        const response = await getAnthropic().messages.create({
          model: "claude-sonnet-4-6",
          max_tokens: 300,
          system: "You are a plain-English legal explainer. Explain this trust clause in 2-3 sentences for a non-lawyer. Be warm and concrete. Do not give legal advice.",
          messages: [{ role: "user", content: `Explain this clause titled "${clause.title}":\n\n${renderedBody}` }],
        });
        explanation = response.content[0].type === "text" ? response.content[0].text : explanation;
      } catch {
        // Non-fatal
      }

      await supabase.from("generated_document_clauses").insert({
        generated_document_id: generatedDoc.id,
        clause_key: clause.clause_key,
        clause_type: clause.clause_type,
        sort_order: i + 1,
        rendered_body: renderedBody,
        plain_english: explanation,
      });
    }

    // 9. Update trust status
    await supabase
      .from("trusts")
      .update({ status: "attorney_review" })
      .eq("id", trustId);

    return NextResponse.json({
      success: true,
      documentId: generatedDoc.id,
      clauseCount: renderedClauses.length,
    });
  } catch (error: any) {
    console.error("Document generation error:", error?.message || error);
    return NextResponse.json(
      { error: error.message || "Document generation failed" },
      { status: 500 }
    );
  }
}

function toRoman(num: number): string {
  const romanNumerals: [number, string][] = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let result = "";
  for (const [value, symbol] of romanNumerals) {
    while (num >= value) { result += symbol; num -= value; }
  }
  return result;
}

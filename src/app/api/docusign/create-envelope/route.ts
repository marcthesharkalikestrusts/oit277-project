// @ts-nocheck
import { NextResponse, type NextRequest } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";

const DOCUSIGN_CONFIGURED =
  !!process.env.DOCUSIGN_INTEGRATION_KEY &&
  !!process.env.DOCUSIGN_ACCOUNT_ID;

export async function POST(request: NextRequest) {
  const supabase = createServiceRoleClient();

  try {
    const { trustId } = await request.json();

    if (!trustId) {
      return NextResponse.json(
        { error: "trustId is required" },
        { status: 400 }
      );
    }

    // Fetch trust info
    const { data: trust } = await supabase
      .from("trusts")
      .select("id, legal_name")
      .eq("id", trustId)
      .single();

    if (!trust) {
      return NextResponse.json({ error: "Trust not found" }, { status: 404 });
    }

    // If DocuSign is not configured, return simulation mode
    // TODO: Implement full DocuSign REST API integration for production
    // This requires: POST /v2.1/accounts/{id}/envelopes to create envelope
    // Then POST /v2.1/accounts/{id}/envelopes/{envId}/views/recipient for embedded URL
    if (!DOCUSIGN_CONFIGURED) {
      return NextResponse.json({
        simulation: true,
        simulationMode: true,
        message: "DocuSign not configured. Use simulation mode.",
        trustId,
      });
    }

    // Production DocuSign integration via REST API
    // Step 1: Get access token
    const basePath = process.env.DOCUSIGN_BASE_PATH || "https://demo.docusign.net/restapi";
    const accountId = process.env.DOCUSIGN_ACCOUNT_ID!;

    // For MVP: return simulation mode since full DocuSign setup requires
    // OAuth consent flow and developer account configuration
    return NextResponse.json({
      simulation: true,
      simulationMode: true,
      message: "DocuSign integration pending configuration. Using simulation mode.",
      trustId,
    });
  } catch (error: any) {
    console.error("DocuSign create envelope error:", error);
    return NextResponse.json({
      simulation: true,
      simulationMode: true,
      message: `Error: ${error.message}. Falling back to simulation mode.`,
    });
  }
}

import { NextResponse, type NextRequest } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

function getAnthropic() { return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || process.env.NEXT_PUBLIC_ANTHROPIC_API_KEY || 'placeholder' }); }

export async function POST(request: NextRequest) {
  try {
    const { question } = await request.json();

    const response = await getAnthropic().messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 200,
      system:
        "You are a plain-English legal explainer for a trust platform. Explain this trust concept in 2-3 sentences for a non-lawyer. Be warm and concrete. Do not give legal advice.",
      messages: [{ role: "user", content: question }],
    });

    const text =
      response.content[0].type === "text" ? response.content[0].text : "";
    return NextResponse.json({ explanation: text });
  } catch (error: any) {
    console.error("Tooltip error:", error);
    return NextResponse.json(
      { explanation: "Unable to load explanation right now." },
      { status: 500 }
    );
  }
}

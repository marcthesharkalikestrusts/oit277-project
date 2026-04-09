// @ts-nocheck
import { NextResponse, type NextRequest } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/server";
import Anthropic from "@anthropic-ai/sdk";

function getAnthropic() { return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || process.env.NEXT_PUBLIC_ANTHROPIC_API_KEY || 'placeholder' }); }

export async function POST(request: NextRequest) {
  const supabase = createServiceRoleClient();

  try {
    const { trustId, sessionId, message, context } = await request.json();

    if (!trustId || !message) {
      return NextResponse.json(
        { error: "trustId and message are required" },
        { status: 400 }
      );
    }

    // Fetch trust and document info for context
    const { data: trust } = await supabase
      .from("trusts")
      .select("legal_name, jurisdiction, trust_type")
      .eq("id", trustId)
      .single();

    // Fetch the generated document content
    const { data: doc } = await supabase
      .from("generated_documents")
      .select("rendered_content")
      .eq("trust_id", trustId)
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    // Fetch previous messages in session for conversation continuity
    const { data: previousMessages } = await supabase
      .from("assistant_messages")
      .select("role, content")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true })
      .limit(20);

    // Build conversation history
    const conversationHistory: { role: "user" | "assistant"; content: string }[] =
      (previousMessages || []).map((m: any) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      }));

    // Add the new user message
    conversationHistory.push({ role: "user", content: message });

    // Ensure or create assistant session
    const { data: existingSession } = await supabase
      .from("assistant_sessions")
      .select("id")
      .eq("id", sessionId)
      .single();

    if (!existingSession) {
      await supabase.from("assistant_sessions").insert({
        id: sessionId,
        trust_id: trustId,
        session_type: "document_qa",
        status: "active",
      });
    }

    // Log the user message
    await supabase.from("assistant_messages").insert({
      session_id: sessionId,
      role: "user",
      content: message,
    });

    // Build system prompt
    const systemPrompt = `You are a helpful legal document assistant for Veros, a trust creation platform. You help users understand their trust documents in plain English.

Trust Information:
- Name: ${trust?.legal_name || "N/A"}
- Type: ${trust?.trust_type || "Revocable Living Trust"}
- Jurisdiction: ${trust?.jurisdiction || "CA"}

${doc?.rendered_content ? `Full Trust Document:\n${doc.rendered_content}` : ""}

${context ? `Currently viewing section:\n${context}` : ""}

Guidelines:
- Explain legal concepts in simple, everyday language
- Be warm and reassuring but accurate
- Do NOT provide legal advice - you are an explainer, not a lawyer
- If asked something outside the scope of their trust document, politely redirect
- Keep responses concise (2-4 paragraphs max)
- Reference specific sections of their trust when relevant`;

    // Stream response using Claude
    const stream = await getAnthropic().messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 1024,
      system: systemPrompt,
      messages: conversationHistory,
      stream: true,
    });

    // Create a readable stream for the response
    const encoder = new TextEncoder();
    let fullResponse = "";

    const readableStream = new ReadableStream({
      async start(controller) {
        try {
          for await (const event of stream) {
            if (
              event.type === "content_block_delta" &&
              event.delta.type === "text_delta"
            ) {
              const text = event.delta.text;
              fullResponse += text;
              controller.enqueue(encoder.encode(text));
            }
          }

          // Log the assistant response after streaming completes
          await supabase.from("assistant_messages").insert({
            session_id: sessionId,
            role: "assistant",
            content: fullResponse,
          });

          controller.close();
        } catch (err) {
          console.error("Streaming error:", err);
          controller.error(err);
        }
      },
    });

    return new Response(readableStream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error: any) {
    console.error("Chat error:", error);
    return NextResponse.json(
      { error: error.message || "Chat request failed" },
      { status: 500 }
    );
  }
}

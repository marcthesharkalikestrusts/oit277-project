import { NextResponse, type NextRequest } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";

export const maxDuration = 60;

function getAnthropic() {
  return new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY || process.env.NEXT_PUBLIC_ANTHROPIC_API_KEY || 'placeholder',
  });
}

async function compressImage(buffer: ArrayBuffer): Promise<{ base64: string; mediaType: string }> {
  const compressed = await sharp(Buffer.from(buffer))
    .resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();

  return {
    base64: compressed.toString("base64"),
    mediaType: "image/jpeg",
  };
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File;
    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const buffer = await file.arrayBuffer();
    const { base64, mediaType } = await compressImage(buffer);

    console.log("OCR: compressed image size:", Math.round(base64.length / 1024), "KB");

    const response = await getAnthropic().messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 500,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: mediaType as any,
                data: base64,
              },
            },
            {
              type: "text",
              text: `Extract the following information from this government-issued ID document. Return ONLY a JSON object with these fields:
- legal_name: full name as shown on ID
- date_of_birth: in YYYY-MM-DD format
- id_number: document number
- expiry_date: in YYYY-MM-DD format (null if not visible)
- issuing_country: country code (e.g., "US")

Return only the JSON, no other text.`,
            },
          ],
        },
      ],
    });

    const text =
      response.content[0].type === "text" ? response.content[0].text : "";

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return NextResponse.json(
        { error: "Failed to extract information" },
        { status: 500 }
      );
    }

    const extracted = JSON.parse(jsonMatch[0]);
    return NextResponse.json(extracted);
  } catch (error: any) {
    console.error("OCR error:", error?.message || error);
    return NextResponse.json(
      { error: error.message || "OCR extraction failed" },
      { status: 500 }
    );
  }
}

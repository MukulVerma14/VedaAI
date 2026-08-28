import { NextRequest, NextResponse } from "next/server";
import { extractQuestions } from "@/lib/gemini";
import { attachIds } from "@/lib/mapping";
import type { PageImage } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const { pages }: { pages: PageImage[] } = await req.json();
    if (!pages?.length) {
      return NextResponse.json({ error: "No pages provided" }, { status: 400 });
    }
    const { data: raw, model } = await extractQuestions(pages);
    const questions = attachIds(raw);
    return NextResponse.json({ questions, model });
  } catch (err: any) {
    console.error("extract-questions error", err);
    return NextResponse.json({ error: err.message ?? "Extraction failed" }, { status: 500 });
  }
}

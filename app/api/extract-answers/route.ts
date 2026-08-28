import { NextRequest, NextResponse } from "next/server";
import { extractAnswers } from "@/lib/gemini";
import { attachAnswerIds, splitEmbeddedAnswers } from "@/lib/mapping";
import type { PageImage } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const { pages, questionNumbers }: { pages: PageImage[]; questionNumbers?: string[] } = await req.json();
    if (!pages?.length) {
      return NextResponse.json({ error: "No pages provided" }, { status: 400 });
    }
    const { data: raw, model } = await extractAnswers(pages, questionNumbers ?? []);
    
    console.log(`[Diagnostic] Raw answers from extractAnswers (Count: ${raw.length}):`);
    raw.forEach((b, idx) => {
      console.log(`  Block [${idx}]: label="${b.detectedLabel}", text="${b.text.slice(0, 100).replace(/\n/g, " ")}..."`);
    });

    const splitRaw = splitEmbeddedAnswers(raw);

    console.log(`[Diagnostic] Answers after splitEmbeddedAnswers (Count: ${splitRaw.length}):`);
    splitRaw.forEach((b, idx) => {
      console.log(`  Block [${idx}]: label="${b.detectedLabel}", text="${b.text.slice(0, 100).replace(/\n/g, " ")}..."`);
    });

    const answers = attachAnswerIds(splitRaw);
    return NextResponse.json({ answers, model });
  } catch (err: any) {
    console.error("extract-answers error", err);
    return NextResponse.json({ error: err.message ?? "Extraction failed" }, { status: 500 });
  }
}

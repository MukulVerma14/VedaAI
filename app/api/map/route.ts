import { NextRequest, NextResponse } from "next/server";
import { mapAnswersToQuestions } from "@/lib/mapping";
import type { Question, AnswerBlock } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const { questions, answers }: { questions: Question[]; answers: AnswerBlock[] } = await req.json();
    
    console.log(`[Diagnostic] Answers received in /api/map (Count: ${answers?.length}):`);
    answers?.forEach((b) => {
      console.log(`  Answer [${b.id}]: label="${b.detectedLabel}", text="${b.text.slice(0, 100).replace(/\n/g, " ")}..."`);
    });

    const { mappings, models } = await mapAnswersToQuestions(questions ?? [], answers ?? []);
    return NextResponse.json({ mappings, models });
  } catch (err: any) {
    console.error("map error", err);
    return NextResponse.json({ error: err.message ?? "Mapping failed" }, { status: 500 });
  }
}

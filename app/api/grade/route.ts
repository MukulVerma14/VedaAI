import { NextRequest, NextResponse } from "next/server";
import { gradeAnswer } from "@/lib/gemini";

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  try {
    const { questionText, answerText }: { questionText: string; answerText: string } = await req.json();
    if (!questionText || !answerText) {
      return NextResponse.json({ error: "questionText and answerText are required" }, { status: 400 });
    }
    console.log(`[api/grade] Grading request answerText: "${answerText}"`);
    const { data: grade, model } = await gradeAnswer(questionText, answerText);
    return NextResponse.json({ grade, model });
  } catch (err: any) {
    console.error("grade error", err);
    return NextResponse.json({ error: err.message ?? "Grading failed" }, { status: 500 });
  }
}

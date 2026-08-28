import { NextRequest, NextResponse } from "next/server";
import { checkContinuation } from "@/lib/gemini";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const { crop1, crop2 } = await req.json();
    if (!crop1 || !crop2) {
      return NextResponse.json({ error: "Missing crop images" }, { status: 400 });
    }
    const { data: continues, model } = await checkContinuation(crop1, crop2);
    return NextResponse.json({ continues, model });
  } catch (err: any) {
    console.error("check-continuation error", err);
    return NextResponse.json({ error: err.message ?? "Boundary check failed" }, { status: 500 });
  }
}

"use client";

import "../lib/polyfill";
import { useState, useRef, useEffect } from "react";
import { UploadZone } from "@/components/UploadZone";
import { ProgressSteps, type StepStatus } from "@/components/ProgressSteps";
import { QuestionPanel } from "@/components/QuestionPanel";
import { AnswerSheetViewer } from "@/components/AnswerSheetViewer";
import { useStage } from "@/components/StageContext";
import { filesToPageImages, cropLabel, cropBBox } from "@/lib/pdfToImages";
import type { PageImage, Question, AnswerBlock, Mapping, GradeResult } from "@/lib/types";

type Stage = "upload" | "processing" | "results";

const STEP_LABELS = [
  "Reading files",
  "Extracting questions",
  "Extracting answers",
  "Mapping answers to questions",
];

export default function Home() {
  const { stage, setStage } = useStage();
  const [questionFiles, setQuestionFiles] = useState<File[]>([]);
  const [answerFiles, setAnswerFiles] = useState<File[]>([]);
  const [stepStatuses, setStepStatuses] = useState<StepStatus[]>(["pending", "pending", "pending", "pending"]);
  const [error, setError] = useState<string | null>(null);

  const [answerPages, setAnswerPages] = useState<PageImage[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<AnswerBlock[]>([]);
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [selected, setSelected] = useState<Mapping | null>(null);
  const [grades, setGrades] = useState<Record<string, GradeResult>>({});
  const [gradingId, setGradingId] = useState<string | null>(null);

  // Mobile results tab switcher state ("questions" | "answer")
  const [mobileTab, setMobileTab] = useState<"questions" | "answer">("questions");

  const abortControllerRef = useRef<AbortController | null>(null);

  // Abort background mapping fetches if the user navigates back to the upload screen
  useEffect(() => {
    if (stage === "upload" && abortControllerRef.current) {
      console.log("[Cancellation] Stage changed back to upload. Aborting ongoing mapping task...");
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, [stage]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  function setStep(i: number, status: StepStatus) {
    setStepStatuses((prev) => prev.map((s, idx) => (idx === i ? status : s)));
  }

  async function handleProcess() {
    setError(null);
    setStage("processing");
    setStepStatuses(["active", "pending", "pending", "pending"]);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const signal = controller.signal;

    try {
      const [qPages, aPages] = await Promise.all([
        filesToPageImages(questionFiles),
        filesToPageImages(answerFiles),
      ]);
      if (signal.aborted) return;
      setAnswerPages(aPages);
      setStep(0, "done");

      setStep(1, "active");
      const qRes = await fetch("/api/extract-questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pages: qPages }),
        signal,
      }).then((r) => r.json());
      if (signal.aborted) return;
      if (qRes.error) throw new Error(qRes.error);
      setQuestions(qRes.questions);
      setStep(1, "done");

      setStep(2, "active");
      const aRes = await fetch("/api/extract-answers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pages: aPages, questionNumbers: qRes.questions.map((q: any) => q.number) }),
        signal,
      }).then((r) => r.json());
      if (signal.aborted) return;
      if (aRes.error) throw new Error(aRes.error);

      // 1st pass: Merge pre-detected continuations (already identified by the model in the first pass)
      let answersList = [...aRes.answers];
      const mergedSourceIds = new Set<string>();

      for (let i = 0; i < answersList.length; i++) {
        if (signal.aborted) return;
        const b = answersList[i];
        if (b.continuesOnPage && !mergedSourceIds.has(b.id)) {
          const targetPageBlocks = answersList.filter((a) => a.page === b.continuesOnPage);
          let matchedContinuationBlock: any = null;
          if (b.continuesBBox) {
            let minDist = 0.3; // matching threshold
            for (const tb of targetPageBlocks) {
              const dist = Math.abs(tb.bbox.x - b.continuesBBox.x) + 
                           Math.abs(tb.bbox.y - b.continuesBBox.y) + 
                           Math.abs(tb.bbox.w - b.continuesBBox.w) + 
                           Math.abs(tb.bbox.h - b.continuesBBox.h);
              if (dist < minDist) {
                minDist = dist;
                matchedContinuationBlock = tb;
              }
            }
          }
          if (!matchedContinuationBlock && targetPageBlocks.length > 0) {
            // fallback to top-most block on the target page
            matchedContinuationBlock = targetPageBlocks.reduce(
              (top, curr) => (curr.bbox.y < top.bbox.y ? curr : top),
              targetPageBlocks[0]
            );
          }

          if (matchedContinuationBlock) {
            // Concatenate text
            b.text = b.text + "\n" + matchedContinuationBlock.text;
            console.log(`[Continuation Merge] Merged pre-detected block ${matchedContinuationBlock.id} into ${b.id}`);
            
            // Carry forward next page if it continues further, otherwise lock to the merged block's page and bbox for UI highlight
            if (matchedContinuationBlock.continuesOnPage) {
              b.continuesOnPage = matchedContinuationBlock.continuesOnPage;
              b.continuesBBox = matchedContinuationBlock.continuesBBox;
            } else {
              b.continuesOnPage = matchedContinuationBlock.page;
              b.continuesBBox = matchedContinuationBlock.bbox;
              mergedSourceIds.add(b.id);
            }

            console.log(`[continuation-merge] removing block ${matchedContinuationBlock.id} merged into ${b.id}`);
            // Remove the matched continuation block from answersList
            answersList = answersList.filter((a) => a.id !== matchedContinuationBlock.id);
            // Adjust loop index since we removed a block
            i--;
          }
        }
      }

      // 2nd pass: Targeted page boundary continuation detection
      const pageCount = aPages.length;
      
      for (let p = 1; p < pageCount; p++) {
        if (signal.aborted) return;
        const pBlocks = answersList.filter((a) => a.page === p);
        const nextBlocks = answersList.filter((a) => a.page === p + 1);

        let bottomBlock: any = null;
        for (const b of pBlocks) {
          if (!bottomBlock || (b.bbox.y + b.bbox.h > bottomBlock.bbox.y + bottomBlock.bbox.h)) {
            bottomBlock = b;
          }
        }

        let topBlock: any = null;
        for (const b of nextBlocks) {
          if (!topBlock || b.bbox.y < topBlock.bbox.y) {
            topBlock = b;
          }
        }

        console.log(`[Diagnostic] Considering page boundary p=${p} -> ${p+1}:`);
        console.log(`  - bottomBlock candidate: id=${bottomBlock?.id}, bbox.y+h=${bottomBlock ? (bottomBlock.bbox.y + bottomBlock.bbox.h).toFixed(3) : "null"}, continuesOnPage=${bottomBlock?.continuesOnPage}`);
        console.log(`  - topBlock candidate: id=${topBlock?.id}, bbox.y=${topBlock ? topBlock.bbox.y.toFixed(3) : "null"}, detectedLabel=${topBlock?.detectedLabel}`);

        if (
          bottomBlock &&
          topBlock &&
          (bottomBlock.bbox.y + bottomBlock.bbox.h > 0.85) &&
          (!bottomBlock.continuesOnPage) &&
          (topBlock.bbox.y < 0.15) &&
          (!topBlock.detectedLabel)
        ) {
          console.log(`  - Candidates qualify for checkContinuation. Calling API...`);
          const pageImg1 = aPages.find((pg) => pg.page === p);
          const pageImg2 = aPages.find((pg) => pg.page === p + 1);
          if (pageImg1 && pageImg2) {
            const crop1 = await cropBBox(pageImg1.dataUrl, bottomBlock.bbox);
            const crop2 = await cropBBox(pageImg2.dataUrl, topBlock.bbox);
            if (crop1 && crop2) {
              try {
                const boundaryRes = await fetch("/api/check-continuation", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ crop1, crop2 }),
                  signal,
                }).then((r) => r.json());

                if (signal.aborted) return;
                console.log(`  - API result checkContinuation: continues=${boundaryRes.continues}`);

                if (boundaryRes.continues) {
                  // Merge topBlock into bottomBlock
                  bottomBlock.continuesOnPage = topBlock.page;
                  bottomBlock.continuesBBox = topBlock.bbox;
                  bottomBlock.text = bottomBlock.text + "\n" + topBlock.text;

                  console.log(`[continuation-merge] removing block ${topBlock.id} merged into ${bottomBlock.id}`);
                  // Remove topBlock from list
                  answersList = answersList.filter((a) => a.id !== topBlock.id);
                  console.log(`[Continuation Merge] Merged Answer Block ${topBlock.id} into ${bottomBlock.id} across page ${p} -> ${p+1}`);
                }
              } catch (err) {
                console.error("Boundary continuation check error:", err);
              }
            }
          }
        } else {
          console.log(`  - Candidates DO NOT qualify for checkContinuation.`);
        }
      }

      if (signal.aborted) return;

      // Client-side crop check for each remaining extracted answer block
      const answersWithCrops = await Promise.all(
        answersList.map(async (ans: any) => {
          const pageImg = aPages.find((p) => p.page === ans.page);
          if (pageImg) {
            const cropDataUrl = await cropLabel(pageImg.dataUrl, ans.bbox);
            return { ...ans, labelCropDataUrl: cropDataUrl };
          }
          return ans;
        })
      );

      if (signal.aborted) return;

      console.log(`[Diagnostic] Final answers list sent to mapping (Count: ${answersWithCrops.length}):`);
      answersWithCrops.forEach((b) => {
        console.log(`  Answer [${b.id}]: label="${b.detectedLabel}", text="${b.text.slice(0, 100).replace(/\n/g, " ")}..."`);
      });

      setAnswers(answersWithCrops);
      setStep(2, "done");

      setStep(3, "active");
      const mRes = await fetch("/api/map", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questions: qRes.questions, answers: answersWithCrops }),
        signal,
      }).then((r) => r.json());

      if (signal.aborted) return;
      if (mRes.error) throw new Error(mRes.error);
      setMappings(mRes.mappings);
      setStep(3, "done");

      setStage("results");
      setMobileTab("questions"); // reset mobile view tab
    } catch (e: any) {
      if (e.name === "AbortError") {
        console.log("[Cancellation] handleProcess aborted successfully.");
        return;
      }
      setError(e.message ?? "Something went wrong");
      setStepStatuses((prev) => prev.map((s) => (s === "active" ? "error" : s)));
    }
  }

  async function handleGrade(mapping: Mapping) {
    if (!mapping.question || !mapping.answer) return;
    const key = mapping.question.id;
    setGradingId(key);
    try {
      console.log(`[Grading Sanity Check] Sending answerText for Q${mapping.question.number}: "${mapping.answer.text}"`);
      const res = await fetch("/api/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionText: mapping.question.text, answerText: mapping.answer.text }),
      }).then((r) => r.json());
      if (res.grade) setGrades((prev) => ({ ...prev, [key]: res.grade }));
    } finally {
      setGradingId(null);
    }
  }

  const unansweredCount = mappings.filter((m) => m.status === "unanswered").length;
  const matchedCount = mappings.filter((m) => m.status === "matched").length;

  return (
    <div className="flex-1 flex flex-col min-h-0 w-full">
      {stage === "upload" && (
        <div className="flex-1 flex flex-col justify-center py-6 px-4 md:px-0">
          
          {/* Centered Heading */}
          <div className="text-center max-w-2xl mx-auto mb-2">
            <h1 className="text-3xl md:text-4xl font-extrabold text-[#303030] tracking-tight">
              Upload <span className="bg-[#FFF0EB] text-[#FF5623] px-3.5 py-1 rounded-2xl mx-1 inline-block border border-[#FF5623]/5">Question Paper &amp; Answer Sheets</span>
            </h1>
            <p className="text-xs md:text-sm font-semibold text-neutral-400 mt-2.5">
              Upload both files to get started
            </p>
          </div>

          {/* Decorative Avatar concentric circles graphic */}
          <div className="flex items-center justify-center my-6 shrink-0">
            <div className="relative w-44 h-44 flex items-center justify-center">
              {/* Outer Dashed ring */}
              <div className="absolute inset-0 rounded-full border border-dashed border-[#FF5623]/25 animate-spin" style={{ animationDuration: "35s" }} />
              {/* Inner ring */}
              <div className="absolute inset-3.5 rounded-full border border-neutral-200/80" />
              {/* Inner Dashed ring */}
              <div className="absolute inset-7 rounded-full border border-dashed border-[#FF5623]/15 animate-spin" style={{ animationDuration: "18s", animationDirection: "reverse" }} />
              
              {/* Center icon button with SVG Teacher avatar */}
              <div className="w-24 h-24 rounded-full bg-white shadow-[0_8px_24px_rgba(0,0,0,0.06)] border border-neutral-100/50 flex items-center justify-center z-10 relative overflow-hidden">
                <svg className="w-20 h-20 text-[#FF5623]" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <circle cx="50" cy="50" r="48" fill="#FFF0EB" stroke="#FFE0D5" strokeWidth="1.5"/>
                  <path d="M25 80C25 68.9543 33.9543 60 45 60H55C66.0457 60 75 68.9543 75 80V85H25V80Z" fill="#303030"/>
                  <path d="M42 60L50 68L58 60" stroke="#FFF" strokeWidth="2" strokeLinecap="round"/>
                  <rect x="46" y="52" width="8" height="10" rx="2" fill="#FAD1C5"/>
                  <circle cx="50" cy="38" r="16" fill="#FAD1C5"/>
                  <path d="M32 38C32 28.0589 40.0589 20 50 20C59.9411 20 68 28.0589 68 38V44C68 47 65 48 64 45C62 39 58 36 50 36C42 36 38 39 36 45C35 48 32 47 32 44V38Z" fill="#1C1B1B"/>
                  <rect x="39" y="34" width="8" height="6" rx="1.5" stroke="#E3600F" strokeWidth="1.5" fill="none"/>
                  <rect x="53" y="34" width="8" height="6" rx="1.5" stroke="#E3600F" strokeWidth="1.5" fill="none"/>
                  <line x1="47" y1="37" x2="53" y2="37" stroke="#E3600F" strokeWidth="1.5"/>
                  <path d="M40 70H60C62.2091 70 64 71.7909 64 74V84C64 84.5 63.5 85 63 85H37C36.5 85 36 84.5 36 84V74C36 71.7909 37.7909 70 40 70Z" fill="#FF5623"/>
                  <line x1="44" y1="75" x2="56" y2="75" stroke="#FFF" strokeWidth="1.5"/>
                  <line x1="44" y1="79" x2="56" y2="79" stroke="#FFF" strokeWidth="1.5"/>
                </svg>
              </div>

              {/* 4 absolute floating badges */}
              <div className="absolute top-2 right-6 w-6.5 h-6.5 rounded-full bg-white border border-[#FFF0EB] flex items-center justify-center shadow-sm text-brand-orange animate-bounce" style={{ animationDelay: "0.2s" }}>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div className="absolute top-10 left-1 w-6.5 h-6.5 rounded-full bg-white border border-[#FFF0EB] flex items-center justify-center shadow-sm text-brand-orange animate-pulse">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <div className="absolute bottom-8 right-0.5 w-6.5 h-6.5 rounded-full bg-white border border-[#FFF0EB] flex items-center justify-center shadow-sm text-brand-orange animate-bounce" style={{ animationDelay: "0.6s" }}>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                </svg>
              </div>
              <div className="absolute bottom-1.5 left-8.5 w-6.5 h-6.5 rounded-full bg-white border border-[#FFF0EB] flex items-center justify-center shadow-sm text-brand-orange animate-pulse">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                </svg>
              </div>
            </div>
          </div>

          {/* Upload card container */}
          <div className="bg-white/80 rounded-3xl p-7 max-w-3xl mx-auto w-full border border-neutral-100 flex flex-col md:grid md:grid-cols-2 gap-6 shrink-0 shadow-sm">
            <UploadZone
              label="Question paper"
              hint="Max 10MB"
              accept="application/pdf,image/*"
              files={questionFiles}
              onFiles={setQuestionFiles}
            />
            <UploadZone
              label="Student answer sheet"
              hint="Max 10MB"
              accept="application/pdf,image/*"
              files={answerFiles}
              onFiles={setAnswerFiles}
            />
          </div>

          {/* Action button */}
          <div className="mt-7 text-center shrink-0">
            <button
              onClick={handleProcess}
              disabled={questionFiles.length === 0 || answerFiles.length === 0}
              className={`rounded-full px-12 py-3.5 text-sm font-bold shadow-[0_6px_20px_rgba(43,43,43,0.06)] transition-all ${
                questionFiles.length === 0 || answerFiles.length === 0
                  ? "bg-[#BFBFBF] text-[#E5E5E5] cursor-not-allowed"
                  : "bg-[#303030] text-white hover:bg-black/90 hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
              }`}
            >
              Start Mapping <span className="ml-2 font-black font-mono">→</span>
            </button>
            <p className="text-[10px] text-[#8C8C8C] mt-2 font-medium">
              Once both files are uploaded, you'll able to map answers with questions
            </p>
          </div>
        </div>
      )}

      {stage === "processing" && (
        <div className="flex-1 flex flex-col justify-center items-center bg-white rounded-3xl border border-neutral-100/50 shadow-sm p-8 min-h-0 h-full relative z-10">
          {error ? (
            <ProgressSteps
              steps={STEP_LABELS.map((label, i) => ({ label, status: stepStatuses[i] }))}
              error={error}
              onRetry={() => setStage("upload")}
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-center">
              {/* Star cluster animated graphic */}
              <div className="mb-6 relative w-24 h-24 flex items-center justify-center">
                {/* Large Center Star */}
                <svg className="w-14 h-14 text-[#FF5623] animate-pulse" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 2l2.4 6.6 6.6 2.4-6.6 2.4-2.4 6.6-2.4-6.6-6.6-2.4 6.6-2.4z"/>
                </svg>
                {/* Medium Star (bottom-left) */}
                <svg className="w-9 h-9 text-[#FF5623] absolute bottom-0 left-2 animate-pulse" style={{ animationDelay: "0.2s" }} fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 2l2.4 6.6 6.6 2.4-6.6 2.4-2.4 6.6-2.4-6.6-6.6-2.4 6.6-2.4z"/>
                </svg>
                {/* Small Star (bottom-right) */}
                <svg className="w-6 h-6 text-[#FF5623] absolute bottom-4 right-1 animate-pulse" style={{ animationDelay: "0.4s" }} fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 2l2.4 6.6 6.6 2.4-6.6 2.4-2.4 6.6-2.4-6.6-6.6-2.4 6.6-2.4z"/>
                </svg>
                {/* Small Dot (top-left) */}
                <div className="w-2.5 h-2.5 rounded-full bg-[#FF5623] absolute top-6 left-3 animate-ping" />
              </div>

              <h2 className="text-2xl md:text-3xl font-extrabold text-[#303030] tracking-tight">
                Extracting...
              </h2>
              <p className="text-xs md:text-sm font-semibold text-neutral-400 mt-2">
                This may take a while
              </p>
            </div>
          )}
        </div>
      )}

      {stage === "results" && (
        <div className="flex-1 flex flex-col min-h-0 w-full relative">
          
          {/* Top Info Header Summary Block */}
          <div className="flex items-center gap-3 mb-4 text-xs font-semibold shrink-0">
            <div className="bg-[#34AC15]/10 text-green-34 px-3.5 py-1.5 rounded-full flex items-center gap-1.5 border border-green-34/5 shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-green-34" />
              <span>{matchedCount} Answered</span>
            </div>
            <div className="bg-[#E3600F]/10 text-warn-orange px-3.5 py-1.5 rounded-full flex items-center gap-1.5 border border-warn-orange/5 shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-warn-orange" />
              <span>{unansweredCount} Unanswered</span>
            </div>
          </div>

          {/* Desktop view (Side-by-side) */}
          <div className="hidden md:grid grid-cols-[1fr_auto_1fr] gap-0 flex-1 min-h-0 overflow-hidden h-[calc(100vh-172px)] pb-4">
            
            {/* Left Panel */}
            <div className="h-full overflow-hidden flex flex-col min-w-0 pr-1">
              <QuestionPanel
                mappings={mappings}
                selectedId={selected?.question?.id ?? selected?.answer?.id ?? null}
                onSelect={(m) => {
                  setSelected(m);
                }}
                grades={grades}
                gradingId={gradingId}
                onGrade={handleGrade}
              />
            </div>

            {/* Split Handle divider */}
            <div className="flex items-center justify-center relative w-0 shrink-0">
              <div className="absolute w-3 h-14 bg-white/95 backdrop-blur rounded-full shadow-[0_4px_16px_rgba(0,0,0,0.12)] border border-neutral-100 flex flex-col gap-1 items-center justify-center z-20 pointer-events-none mx-[-6px]">
                <div className="w-1 h-1 rounded-full bg-neutral-300" />
                <div className="w-1 h-1 rounded-full bg-neutral-300" />
                <div className="w-1 h-1 rounded-full bg-neutral-300" />
              </div>
            </div>

            {/* Right Panel */}
            <div className="h-full overflow-hidden flex flex-col min-w-0 pl-1">
              <AnswerSheetViewer pages={answerPages} activeMapping={selected} />
            </div>
          </div>

          {/* Mobile view (Segmented toggler) */}
          <div className="flex md:hidden flex-col flex-1 min-h-0 pb-4">
            
            {/* Segmented Control Track */}
            <div className="bg-[#F6F6F6] rounded-full p-1 flex w-full max-w-[280px] mx-auto mb-4 border border-neutral-200/50 shrink-0">
              <button
                onClick={() => setMobileTab("questions")}
                className={`flex-1 py-2 text-xs font-extrabold rounded-full transition-all duration-200 ${
                  mobileTab === "questions" ? "bg-dark-30 text-white shadow-sm" : "text-neutral-500 hover:text-dark-30"
                }`}
              >
                Questions
              </button>
              <button
                onClick={() => setMobileTab("answer")}
                className={`flex-1 py-2 text-xs font-extrabold rounded-full transition-all duration-200 ${
                  mobileTab === "answer" ? "bg-dark-30 text-white shadow-sm" : "text-neutral-500 hover:text-dark-30"
                }`}
              >
                Answer Sheet
              </button>
            </div>

            {/* Tab Panels */}
            <div className="flex-1 min-h-0 relative">
              {mobileTab === "questions" ? (
                <div className="absolute inset-0 flex flex-col overflow-hidden">
                  <QuestionPanel
                    mappings={mappings}
                    selectedId={selected?.question?.id ?? selected?.answer?.id ?? null}
                    onSelect={(m) => {
                      setSelected(m);
                      setMobileTab("answer"); // Automatically shift to the highlight
                    }}
                    grades={grades}
                    gradingId={gradingId}
                    onGrade={handleGrade}
                  />
                </div>
              ) : (
                <div className="absolute inset-0 flex flex-col overflow-hidden">
                  <AnswerSheetViewer pages={answerPages} activeMapping={selected} />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


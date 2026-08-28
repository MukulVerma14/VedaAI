"use client";

import { useState, useEffect } from "react";
import type { Mapping, GradeResult } from "@/lib/types";

// Helper to parse question number into a main number and a sub-part letter
// E.g. "11 (a)" -> main "11", sub "a."
// "11a" -> main "11", sub "a."
// "2" -> main "2", sub null
function parseQuestionNumber(numStr: string) {
  const clean = numStr.trim();
  const match = clean.match(/^(\d+)\s*\(?([a-zA-Z])\)?$/) || clean.match(/^(\d+)\s*-?\s*([a-zA-Z])$/);
  if (match) {
    return { main: match[1], sub: `${match[2]}.` };
  }
  return { main: clean, sub: null };
}

export function QuestionPanel({
  mappings,
  selectedId,
  onSelect,
  grades,
  gradingId,
  onGrade,
}: {
  mappings: Mapping[];
  selectedId: string | null;
  onSelect: (mapping: Mapping) => void;
  grades: Record<string, GradeResult>;
  gradingId: string | null;
  onGrade: (mapping: Mapping) => void;
}) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Ordered: real questions first (printed order), then unmapped answers at the bottom.
  const questionMappings = mappings
    .filter((m) => m.question)
    .sort((a, b) => a.question!.order - b.question!.order);
  
  const unmappedAnswers = mappings.filter((m) => !m.question && m.answer);

  const isAllExpanded = questionMappings.length > 0 && questionMappings.every((m) => expandedIds[m.question!.id]);

  const toggleExpand = (id: string, mapping: Mapping) => {
    const nextState = !expandedIds[id];
    setExpandedIds((prev) => ({ ...prev, [id]: nextState }));
    
    // Lazy grade if expanding and answer is present
    if (nextState && mapping.answer && !grades[id] && gradingId !== id) {
      onGrade(mapping);
    }
  };

  const handleExpandAllToggle = () => {
    if (isAllExpanded) {
      // Collapse all
      setExpandedIds({});
    } else {
      // Expand all and trigger grading for all ungraded answers
      const newExpanded: Record<string, boolean> = {};
      questionMappings.forEach((m) => {
        const id = m.question!.id;
        newExpanded[id] = true;
        if (m.answer && !grades[id] && gradingId !== id) {
          onGrade(m);
        }
      });
      setExpandedIds(newExpanded);
    }
  };

  return (
    <div className="flex flex-col h-full bg-white/50 border border-white/20 rounded-[20px] overflow-hidden shadow-sm">
      {/* Header Panel */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-100 shrink-0 bg-white/30">
        <span className="text-sm font-bold text-dark-30">
          Extracted Questions (from paper)
        </span>
        <button
          onClick={handleExpandAllToggle}
          className="text-[11px] font-bold bg-dark-30 text-white px-3 py-1.5 rounded-full hover:bg-dark-27 transition-all shadow-sm cursor-pointer"
        >
          {isAllExpanded ? "Collapse All" : "Expand All"}
        </button>
      </div>

      {/* Scrollable Questions list */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0">
        {questionMappings.map((m) => {
          const q = m.question!;
          const id = q.id;
          const isSelected = selectedId === id;
          const isExpanded = !!expandedIds[id];
          const hasAnswer = !!m.answer;
          
          const { main, sub } = parseQuestionNumber(q.number);
          
          // Score pill color formatting
          const grade = grades[id];
          let scorePill = null;
          if (grade) {
            const isFull = grade.score === grade.maxScore;
            const isZero = grade.score === 0;
            if (isFull) {
              scorePill = (
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-[#34AC15]/10 text-green-34 shrink-0">
                  {grade.score} / {grade.maxScore} pt
                </span>
              );
            } else if (isZero) {
              scorePill = (
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-[#C0350A]/10 text-err-red shrink-0">
                  {grade.score} / {grade.maxScore} pt
                </span>
              );
            } else {
              scorePill = (
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-[#E3600F]/10 text-warn-orange shrink-0">
                  {grade.score} / {grade.maxScore} pt
                </span>
              );
            }
          }

          return (
            <div
              key={id}
              onClick={() => {
                if (hasAnswer) onSelect(m);
              }}
              className={`rounded-2xl border transition-all ${
                isSelected
                  ? "border-[#FF5623]/30 bg-[#FF5623]/5 ring-1 ring-[#FF5623]/10"
                  : hasAnswer
                  ? "border-neutral-100 bg-white hover:border-neutral-200"
                  : "border-neutral-100 bg-neutral-50/50 opacity-60"
              } p-3.5 ${hasAnswer ? "cursor-pointer" : "cursor-default"}`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  {/* Circular number badge */}
                  <div
                    className={`w-7.5 h-7.5 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                      isSelected
                        ? "bg-brand-orange text-white shadow-[0_4px_12px_rgba(255,86,35,0.3)]"
                        : "bg-dark-2b/85 text-white"
                    }`}
                  >
                    {main}
                  </div>

                  {/* Sub-part badge */}
                  {sub && (
                    <div className="w-6.5 h-6.5 rounded-full bg-[#F3F3F3] border border-neutral-200 text-[#6C6C6C] flex items-center justify-center text-xs font-bold shrink-0">
                      {sub}
                    </div>
                  )}

                  {/* Question Text */}
                  <p className="text-xs font-bold text-dark-30 truncate mt-0.5" title={q.text}>
                    {q.text}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {/* Score pill */}
                  {scorePill}

                  {/* Uncertain match indicator */}
                  {m.status === "matched" && m.matchConfidence !== "label-high" && (
                    <span
                      className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#E3600F]/10 text-warn-orange border border-warn-orange/10 font-bold"
                      title={
                        m.matchConfidence === "label-low"
                          ? "Matched using low-confidence handwritten label"
                          : "Matched using semantic AI fallback"
                      }
                    >
                      ⚠️ Uncertain
                    </span>
                  )}

                  {/* Chevron Expand Button */}
                  {hasAnswer && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleExpand(id, m);
                      }}
                      className="text-neutral-400 hover:text-dark-30 p-0.5 rounded-lg hover:bg-neutral-50 cursor-pointer"
                    >
                      <svg
                        className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                  )}
                </div>
              </div>

              {/* Expandable Feedback Section */}
              {isExpanded && hasAnswer && (
                <div className="mt-3.5 bg-[#F6F6F6] rounded-xl p-3.5 border border-neutral-100 flex flex-col gap-1.5 text-left">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-extrabold text-neutral-400 uppercase tracking-wider">
                      AI Grading Feedback
                    </span>
                    {gradingId === id && (
                      <span className="flex items-center gap-1 text-[9px] font-bold text-brand-orange animate-pulse">
                        <svg className="animate-spin w-2.5 h-2.5 text-brand-orange" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        GRADING
                      </span>
                    )}
                  </div>
                  {gradingId === id ? (
                    <p className="text-xs text-neutral-400 italic">Evaluating student's handwritten response...</p>
                  ) : grade ? (
                    <p className="text-xs text-neutral-600 leading-relaxed font-semibold">
                      {grade.feedback}
                    </p>
                  ) : (
                    <p className="text-xs text-neutral-400 italic">No feedback returned.</p>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Unmapped Answers */}
        {unmappedAnswers.length > 0 && (
          <div className="mt-6 border-t border-neutral-100 pt-4">
            <p className="text-[10px] font-extrabold text-neutral-400 uppercase tracking-wider mb-3 px-1">
              Unmapped Student Responses ({unmappedAnswers.length})
            </p>
            {unmappedAnswers.map((m) => {
              const ans = m.answer!;
              const isSelected = selectedId === ans.id;
              return (
                <button
                  key={ans.id}
                  onClick={() => onSelect(m)}
                  className={`w-full text-left rounded-2xl border p-3.5 mb-2 transition-all flex flex-col gap-1.5 ${
                    isSelected
                      ? "border-[#FF5623]/30 bg-[#FF5623]/5 ring-1 ring-[#FF5623]/10"
                      : "border-neutral-100 bg-white hover:border-neutral-200"
                  }`}
                >
                  <span className="font-bold text-xs text-neutral-400">
                    {ans.detectedLabel ? `Detected Label: "${ans.detectedLabel}"` : "No detected label"}
                  </span>
                  <p className="text-xs text-neutral-500 font-medium line-clamp-2 leading-relaxed">
                    {ans.text}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

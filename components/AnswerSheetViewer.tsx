"use client";

import { useEffect, useState } from "react";
import type { BBox, PageImage, Mapping } from "@/lib/types";

export function AnswerSheetViewer({
  pages,
  activeMapping,
}: {
  pages: PageImage[];
  activeMapping: Mapping | null;
}) {
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(100); // Zoom in percentage (50% to 200%)
  const [secondBox, setSecondBox] = useState<{ page: number; bbox: BBox } | null>(null);

  const activeBox: { page: number; bbox: BBox } | null = activeMapping?.answer
    ? { page: activeMapping.answer.page, bbox: activeMapping.answer.bbox }
    : null;

  useEffect(() => {
    if (activeBox) {
      setCurrentPage(activeBox.page);
      if (activeMapping?.answer?.continuesOnPage && activeMapping.answer.continuesBBox) {
        setSecondBox({
          page: activeMapping.answer.continuesOnPage,
          bbox: activeMapping.answer.continuesBBox,
        });
        console.log(
          `[Continuation Badge Debug] Placing continuation badge for active answer block "${activeMapping.answer.id}" using bbox:`,
          activeMapping.answer.bbox
        );
      } else {
        setSecondBox(null);
      }
    }
  }, [activeMapping]);

  const pageImage = pages.find((p) => p.page === currentPage);
  const boxForThisPage =
    activeBox?.page === currentPage ? activeBox.bbox : secondBox?.page === currentPage ? secondBox.bbox : null;

  // Zoom handlers
  const handleZoomOut = () => {
    setZoom((z) => Math.max(50, z - 25));
  };

  const handleZoomIn = () => {
    setZoom((z) => Math.min(200, z + 25));
  };

  // Get current active question label for highlight badge
  const highlightLabel = activeMapping?.question?.number
    ? `Q${activeMapping.question.number}`
    : activeMapping?.answer?.detectedLabel
    ? `Ans (${activeMapping.answer.detectedLabel})`
    : "Answer";

  return (
    <div className="flex flex-col h-full bg-[#E5E5E5] rounded-[20px] overflow-hidden border border-neutral-200 shadow-sm">
      {/* Dark Toolbar */}
      <div className="bg-[#303030] h-16 px-4 md:px-5 flex items-center justify-between text-white shrink-0">
        <span className="text-sm font-bold tracking-wide">Answer Sheet</span>

        {/* Toolbar Controls */}
        <div className="flex items-center gap-3">
          {/* Zoom Group */}
          <div className="bg-white/10 rounded-lg p-0.5 flex items-center gap-1.5 border border-white/5">
            <button
              onClick={handleZoomOut}
              disabled={zoom <= 50}
              title="Zoom Out"
              className="w-7 h-7 rounded flex items-center justify-center hover:bg-white/10 text-white disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer font-bold"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 12H5" />
              </svg>
            </button>
            <span className="text-xs font-bold min-w-[38px] text-center text-neutral-300">
              {zoom}%
            </span>
            <button
              onClick={handleZoomIn}
              disabled={zoom >= 200}
              title="Zoom In"
              className="w-7 h-7 rounded flex items-center justify-center hover:bg-white/10 text-white disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer font-bold"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7-7H5" />
              </svg>
            </button>
          </div>

          {/* Pagination Group */}
          <div className="bg-white/10 rounded-lg p-0.5 flex items-center gap-1 border border-white/5">
            <button
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              title="Previous Page"
              className="w-7 h-7 rounded flex items-center justify-center hover:bg-white/10 text-white disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <span className="text-xs font-bold px-1.5 text-neutral-300 whitespace-nowrap">
              Page {currentPage} of {pages.length}
            </span>
            <button
              disabled={currentPage >= pages.length}
              onClick={() => setCurrentPage((p) => Math.min(pages.length, p + 1))}
              title="Next Page"
              className="w-7 h-7 rounded flex items-center justify-center hover:bg-white/10 text-white disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Answer Sheet Display Area */}
      <div className="relative flex-1 overflow-auto bg-[#E5E5E5] p-4 flex justify-center items-start">
        {pageImage ? (
          <div
            className="relative mx-auto transition-all duration-200 shadow-lg border border-neutral-300 bg-white"
            style={{ width: `${zoom}%`, minWidth: "300px" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pageImage.dataUrl}
              alt={`Answer sheet page ${currentPage}`}
              className="block w-full h-auto"
            />
            
            {/* Highlight Box Bounding Box Overlay */}
            {boxForThisPage && (
              <div
                className="absolute border-2 border-[#3DD218] bg-[#3DD218]/10 rounded-xl transition-all"
                style={{
                  left: `${boxForThisPage.x * 100}%`,
                  top: `${boxForThisPage.y * 100}%`,
                  width: `${boxForThisPage.w * 100}%`,
                  height: `${boxForThisPage.h * 100}%`,
                }}
              >
                {/* Matched Question Tag Label Badge */}
                <div className="absolute bottom-[100%] left-0 translate-y-[2px] bg-[#34AC15] text-white text-[10px] font-extrabold px-2 py-0.5 rounded-t-lg shadow-sm whitespace-nowrap animate-fade-in">
                  {highlightLabel}
                </div>

                {/* Continues on page badge (positioned just below/beside the box) */}
                {currentPage === activeMapping?.answer?.page && activeMapping.answer.continuesOnPage && (
                  <div className="absolute top-[100%] right-0 translate-y-[-2px] bg-[#303030] text-white text-[10px] font-extrabold px-2.5 py-1 rounded-b-lg shadow-md border border-white/5 whitespace-nowrap z-20 animate-fade-in">
                    Continues on page {activeMapping.answer.continuesOnPage}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-neutral-400 text-sm font-semibold">
            No pages rendered
          </div>
        )}
      </div>
    </div>
  );
}

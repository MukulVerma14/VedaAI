"use client";

import { useRef, useState, useEffect } from "react";

// Helper to get PDF.js for page counting
async function getPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();
  return pdfjs;
}

export function UploadZone({
  label,
  hint,
  accept,
  files,
  onFiles,
  disabled,
}: {
  label: string;
  hint: string;
  accept: string;
  files: File[];
  onFiles: (files: File[]) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [totalPageCount, setTotalPageCount] = useState<number | null>(null);
  const [loadingPages, setLoadingPages] = useState(false);

  const hasFiles = files.length > 0;

  useEffect(() => {
    if (!hasFiles) {
      setTotalPageCount(null);
      return;
    }

    let active = true;
    setLoadingPages(true);

    async function countTotalPages() {
      let total = 0;
      const pdfjs = await getPdfjs();
      for (const file of files) {
        if (!active) return;
        if (file.type === "application/pdf") {
          try {
            const buffer = await file.arrayBuffer();
            const pdf = await pdfjs.getDocument({ data: buffer }).promise;
            total += pdf.numPages;
          } catch (err) {
            console.error("PDF page counting error:", err);
            total += 1; // fallback
          }
        } else if (file.type.startsWith("image/")) {
          total += 1;
        } else {
          total += 1;
        }
      }
      if (active) {
        setTotalPageCount(total);
        setLoadingPages(false);
      }
    }

    countTotalPages().catch((err) => {
      console.error("Failed counting pages:", err);
      if (active) {
        setTotalPageCount(files.length);
        setLoadingPages(false);
      }
    });

    return () => {
      active = false;
    };
  }, [files, hasFiles]);

  const handleRemoveFile = (e: React.MouseEvent, indexToRemove: number) => {
    e.stopPropagation();
    const updated = files.filter((_, idx) => idx !== indexToRemove);
    onFiles(updated);
    if (inputRef.current) inputRef.current.value = "";
  };

  // Format label text to emphasize the document type in orange
  const renderLabel = () => {
    const lower = label.toLowerCase();
    if (lower.includes("question")) {
      return (
        <span className="font-semibold text-sm md:text-base text-dark-30 mt-3 block">
          Upload <span className="text-brand-orange">Question Paper</span>
        </span>
      );
    } else if (lower.includes("answer")) {
      return (
        <span className="font-semibold text-sm md:text-base text-dark-30 mt-3 block">
          Upload <span className="text-brand-orange">Answer Sheet</span>
        </span>
      );
    }
    return (
      <span className="font-semibold text-sm md:text-base text-dark-30 mt-3 block">
        Upload <span className="text-brand-orange">{label}</span>
      </span>
    );
  };

  if (hasFiles) {
    // FILLED STATE (SCROLLABLE LIST)
    return (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (disabled) return;
          const dropped = Array.from(e.dataTransfer.files);
          if (dropped.length) onFiles([...files, ...dropped]);
        }}
        className={`relative h-[181px] w-full rounded-2xl bg-white border p-4 flex flex-col justify-between shadow-sm transition-all ${
          dragOver ? "border-brand-orange bg-brand-orange/5" : "border-neutral-300"
        }`}
      >
        
        {/* Scrollable File List */}
        <div className="flex-1 overflow-y-auto pr-1 space-y-1.5 min-h-0 mb-2">
          {files.map((file, idx) => {
            const isPdf = file.type === "application/pdf";
            const fileSizeMB = (file.size / (1024 * 1024)).toFixed(2);
            return (
              <div
                key={idx}
                className="flex items-center justify-between bg-neutral-50 border border-neutral-100 rounded-xl p-2 hover:border-neutral-200 transition-colors"
              >
                <div className="flex gap-2.5 items-center min-w-0 flex-1">
                  {/* File Icon Chip */}
                  {isPdf ? (
                    <div className="w-8.5 h-8.5 shrink-0 rounded-lg bg-red-50 border border-red-200/30 flex items-center justify-center">
                      <span className="text-[8px] font-extrabold text-red-600 tracking-wider">PDF</span>
                    </div>
                  ) : (
                    <div className="w-8.5 h-8.5 shrink-0 rounded-lg bg-blue-50 border border-blue-200/30 flex items-center justify-center">
                      <span className="text-[8px] font-extrabold text-blue-600 tracking-wider">IMG</span>
                    </div>
                  )}

                  {/* Filename details */}
                  <div className="min-w-0">
                    <p className="font-bold text-xs text-dark-30 truncate pr-2 mt-0.5" title={file.name}>
                      {file.name}
                    </p>
                    <p className="text-[10px] text-neutral-400 font-semibold mt-0.5">{fileSizeMB} MB</p>
                  </div>
                </div>

                {/* Remove single file index button */}
                <button
                  onClick={(e) => handleRemoveFile(e, idx)}
                  title="Remove file"
                  className="w-5.5 h-5.5 bg-neutral-200 hover:bg-neutral-300 text-neutral-600 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-sm shrink-0"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            );
          })}
        </div>

        {/* Bottom Actions/Details Row */}
        <div className="flex items-center justify-between text-xs font-bold border-t border-neutral-100 pt-2 shrink-0">
          <button
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
            className="text-brand-orange hover:text-brand-orange/85 flex items-center gap-1.5 cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7-7H5" />
            </svg>
            Add pages
          </button>

          <span className="text-neutral-400 font-semibold">
            {loadingPages ? (
              <span className="inline-flex items-center gap-1">
                <svg className="animate-spin w-3 h-3 text-neutral-400" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                Counting...
              </span>
            ) : totalPageCount !== null ? (
              `${files.length} file${files.length > 1 ? "s" : ""} • ${totalPageCount} page${totalPageCount > 1 ? "s" : ""}`
            ) : (
              `${files.length} file${files.length > 1 ? "s" : ""}`
            )}
          </span>
        </div>
      </div>
    );
  }

  // EMPTY DASHED STATE CARD
  return (
    <div
      onClick={() => !disabled && inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (disabled) return;
        const dropped = Array.from(e.dataTransfer.files);
        if (dropped.length) onFiles([...files, ...dropped]); // Append dropped files
      }}
      className={`h-[181px] w-full rounded-3xl border-2 border-dashed p-6 text-center flex flex-col items-center justify-center transition-all ${
        dragOver
          ? "border-[#FF5623] bg-[#FF5623]/5 scale-[1.01]"
          : "border-[#E5E5E5] bg-white hover:border-neutral-300"
      } ${disabled ? "opacity-50 pointer-events-none" : "cursor-pointer"}`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple
        className="hidden"
        onChange={(e) => {
          const selected = Array.from(e.target.files ?? []);
          if (selected.length) onFiles([...files, ...selected]); // Append selected files
        }}
      />

      {/* Upload Icon */}
      <div className="w-11 h-11 rounded-xl bg-[#F3F3F3] flex items-center justify-center text-[#8C8C8C] mb-2.5 transition-transform">
        <svg className="w-5.5 h-5.5 text-neutral-600" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
        </svg>
      </div>

      {renderLabel()}
      <p className="text-[11px] text-neutral-400 font-semibold mt-1">{hint}</p>
    </div>
  );
}

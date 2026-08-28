"use client";

export type StepStatus = "pending" | "active" | "done" | "error";

interface ProgressStepsProps {
  steps: { label: string; status: StepStatus }[];
  error?: string | null;
  onRetry?: () => void;
}

export function ProgressSteps({ steps, error, onRetry }: ProgressStepsProps) {
  // Find the active step label
  const activeStep = steps.find((s) => s.status === "active");
  const activeLabel = activeStep ? activeStep.label : "Processing...";

  // Check if any step has failed
  const hasFailed = steps.some((s) => s.status === "error") || !!error;

  return (
    <div className="w-full flex items-center justify-center my-8">
      <div className="bg-white rounded-3xl p-8 md:p-12 max-w-md w-full flex flex-col items-center justify-center text-center shadow-major border border-neutral-100/50">
        
        {/* Centered Sparkling SVG Icon */}
        <div className="mb-6 relative">
          <div className="absolute inset-0 bg-brand-orange/10 rounded-full blur-xl animate-pulse" />
          <svg
            className={`w-18 h-18 text-brand-orange relative z-10 ${hasFailed ? "" : "animate-pulse"}`}
            viewBox="0 0 64 64"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Large Sparkle (from Reference) */}
            <path
              d="M36 4C36 18.359 24.359 30 10 30C24.359 30 36 41.641 36 56C36 41.641 47.641 30 62 30C47.641 30 36 18.359 36 4Z"
              fill="#FF5623"
            />
            {/* Small Sparkle (from Reference) */}
            <path
              d="M14 42C14 47.523 9.523 52 4 52C9.523 52 14 56.477 14 62C14 56.477 18.477 52 24 52C18.477 52 14 47.523 14 42Z"
              fill="#FF5623"
              opacity="0.85"
            />
          </svg>
        </div>

        {/* Heading & Subtext */}
        {hasFailed ? (
          <>
            <h2 className="text-xl font-bold text-err-red tracking-tight mb-2">
              Extraction Failed
            </h2>
            <p className="text-xs text-neutral-400 font-medium mb-6">
              An error occurred during processing
            </p>

            {/* Error Message Box */}
            <div className="w-full bg-[#FFE9E2] border border-red-200/50 rounded-2xl p-4 text-left text-xs font-semibold text-err-red mb-6">
              {error || "An unknown error has occurred. Please verify your PDF format."}
            </div>

            {/* Back Button */}
            {onRetry && (
              <button
                onClick={onRetry}
                className="bg-dark-30 text-white rounded-full px-6 py-2.5 text-xs font-semibold hover:bg-dark-27 transition-all shadow-md cursor-pointer"
              >
                Back to Upload
              </button>
            )}
          </>
        ) : (
          <>
            <h2
              className="text-2xl font-extrabold tracking-tight mb-2 bg-clip-text text-transparent"
              style={{
                backgroundImage:
                  "linear-gradient(90deg, #303030, #606060, #808080, #606060, #303030)",
              }}
            >
              Extracting...
            </h2>
            <p className="text-xs text-neutral-400 font-semibold mb-6">
              This may take a while
            </p>

            {/* Dynamic Step Loader */}
            <div className="flex flex-col items-center gap-3 w-full">
              <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#FF5623]/10 border border-[#FF5623]/10 text-brand-orange text-xs font-bold animate-bounce shadow-sm">
                <svg
                  className="animate-spin h-3.5 w-3.5 text-brand-orange"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4.5"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                <span>{activeLabel}...</span>
              </div>

              {/* Progress Steps Dots */}
              <div className="flex gap-1.5 justify-center mt-3">
                {steps.map((s, idx) => (
                  <div
                    key={idx}
                    className={`w-2.5 h-1.5 rounded-full transition-all duration-300 ${
                      s.status === "done"
                        ? "bg-[#34AC15] w-4"
                        : s.status === "active"
                        ? "bg-brand-orange w-4 animate-pulse"
                        : "bg-neutral-200"
                    }`}
                  />
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

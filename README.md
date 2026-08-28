# AI Assessment Extraction & Answer Mapping

Upload a question paper and a student's handwritten answer sheet (PDF or images); the app extracts every question, extracts every handwritten answer block, maps answers to questions, and lets a teacher click a question to see the exact answer region highlighted on the sheet.

---

## What We Have Built & Optimized (Key Updates)

We have built a robust, high-performance mapping pipeline with the following key enhancements:

### 1. Dual-Provider Routing & Persistent Fallbacks
- **Multi-Provider Strategy**:
  - **Text-Only Operations** (`semanticMatch`, `gradeAnswer`): Routed to **Groq** as primary (`openai/gpt-oss-120b`, falling back to `openai/gpt-oss-20b`) to conserve Gemini quota, with Gemini as the tertiary fallback.
  - **Vision/Image Operations** (`extractQuestions`, `extractAnswers`, `checkContinuation`): Routed to **Gemini** as primary (`gemini-2.5-flash`), with **Groq** (`qwen/qwen3.6-27b` preview model) as a vision fallback when Gemini's daily quota is exhausted.
- **Model Fallback Persistence**: Added a module-scoped variable `lastWorkingModelIndex` in `lib/gemini.ts` to remember the last successful model index within the server process. If a model fails or returns a 404 (model not found), it immediately cycles to the next candidate without paying for exponential backoff delays on subsequent calls.

### 2. Multi-Page Continuation Merging & Highlighting
- **Chained Continuation Merge**: Supports pre-detected continuations (where Gemini identifies cross-page flows in the first pass) as well as targeted boundary-pair checks (scanning top/bottom of consecutive pages).
- **Text Concatenation & Grading Logs**: Concatenates answer texts across pages cleanly (using newlines) so that `/api/grade` receives the full content. Client-side and server-side logs monitor the exact `answerText` sent to grading.
- **State Preservation & Bounding Box Overlays**: Uses a `mergedSourceIds` Set on the client to block infinite merge loops while preserving `continuesOnPage` and `continuesBBox` coordinates on the parent answer object. This allows `AnswerSheetViewer` to highlight the continuation box on page 2.
- **Anchored Continuation Badge**: Anchors the "Continues on page X" badge directly to the bottom-right of the active bounding box highlight overlay instead of floating in the main viewport.

### 3. Defensive Answer Splitting & Prompt Tightening
- **Prompt Split Enforcement**: Tightened `ANSWER_EXTRACTION_PROMPT` to enforce block division immediately when a question label (e.g. `2 b)`) is encountered in the handwriting, even with no blank lines or visual spacing.
- **Proportional Defensive Splitting**: Implemented a recursive server-side split `splitEmbeddedAnswers` on raw extraction blocks in `/api/extract-answers` to detect mid-block label patterns and split them proportionally (both text and bounding box height/offset). This prevents page 2 continuation text from swallowing subsequent labeled answers (like Q2(b)), leaving them in the pool to be matched normally.

### 4. Figma Design Alignment & Sidebar Manual Toggles
- **Sidebar & Header Styling**: Matches the Figma layouts exactly. Includes the dark rounded-square VedaAI logo icon, the black-background `AI Teacher's Toolkit` pill button with an orange border, a custom SVG green Delhi Public School seal badge with subtext `Bokaro Steel City`, navigation links styled matching the mockups, a bare back arrow (`←`), and user metadata for `Madhur Rastogi`.
- **Manual Sidebar Collapse**: Toggles the collapsed sidebar manually using the panel collapse button or the expand chevron (`>>`) at the bottom of the collapsed sidebar. Toggling defaults automatically to collapse on processing/results screens unless overridden.
- **Workspace UI**: Added concentric outer rings, a custom SVG illustration of a teacher with glasses holding a red book, floating micro-badge icons (clock, doc, check, pencil), a highlighted title capsule, and standardized mapping buttons with chevrons.
- **Sparkle Loading Cluster**: Created a full-page white container loading card displaying a pulsing cluster of orange stars and sparkles with the bold label `Extracting...` during page processing.

### 5. Active Mapping Task Cancellation on Go Back
- **AbortController Integration**: Added a component-scoped `AbortController` in `app/page.tsx` that triggers immediately when the user navigates back from processing/results to the home upload screen.
- **Zero Waste Background Executions**: Aborts all active network requests and processing loops instantly, ensuring that no redundant LLM extraction, continuation-merge queries, or semantic mapping operations continue in the background.

---

## Approach

**Pipeline:** Upload (PDF or multiple standalone image files) → convert PDFs/images to page images (client-side, `pdfjs-dist`) → extract questions (Gemini/Groq, structured JSON with normalized bounding boxes) → extract answer blocks → map answers to questions (using optimized batch calls for label crops and semantic fitting) → grade.

**Mapping strategy (Global Assignment Tiers):**
To avoid digit misread errors caused by paragraph text biasing Gemini's vision reading, we isolate the label by cropping a small region around the top-left of each answer block's bounding box on the client side using HTML5 Canvas. We then run a robust, content-isolated check on that crop. 

We match questions and answers globally by computing (a) the cropped label reading and (b) a comparative content-only best-fit question number for all blocks. Matching pairs are assigned to one of three tiers based on confidence:
1. **Tier 1 (High Agreement)** — the isolated cropped label read and the comparative content-only best fit both agree on the same question. Maps with high confidence (`"label-high"`).
2. **Tier 2 (Semantic Fit)** — the comparative content-only fit matches the question, overriding or providing a fallback for mismatching or missing labels. Maps with `"semantic"` confidence.
3. **Tier 3 (Label Match)** — the isolated cropped label read matches the question, even if content fit is ambiguous. Maps with `"label-low"` confidence.

Matching pairs are assigned globally in order of confidence tiers (Tier 1 -> Tier 2 -> Tier 3), resolving greedy sequential biases. Anything left over becomes an explicit **unanswered** question or an **unmapped** answer block — both are surfaced in the UI rather than hidden, along with a warning indicator for uncertain matches.

---

## Stack

Next.js 15 (App Router, TypeScript, Tailwind) — single app, no separate backend needed since API routes live alongside the frontend. No auth, no database — all state is in-memory in the browser/React state for the duration of a session, per the assignment's constraints.

---

## Running locally

```bash
npm install
cp .env.local.example .env.local   # add your GEMINI_API_KEY and GROQ_API_KEY
npm run dev
```

---

## Assumptions & limitations

- Handwriting transcription quality depends entirely on Gemini/Groq vision OCR — very messy handwriting may be paraphrased rather than transcribed verbatim; this is disclosed as "best-effort transcription," not treated as ground truth.
- One question paper + one answer sheet per session, where each can be a single PDF file or multiple standalone image files representing sequential pages.
- Bounding boxes are model-estimated, not derived from a separate layout/OCR engine — accuracy is generally good for clearly separated blocks but can be imprecise for very dense or overlapping handwriting.
- Grading is intentionally out-of-critical-path: it's a per-question, on-demand action rather than a blocking step, since it was explicitly marked optional scope.
- No persistence: refreshing the page loses the current session's results (in-memory storage, per constraints).

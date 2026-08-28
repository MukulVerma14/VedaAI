// Normalized bounding box: all values are 0-1 fractions of page width/height,
// so they scale correctly regardless of the rendered image size on screen.
export interface BBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Question {
  id: string; // stable id, e.g. "q-11a"
  number: string; // original printed numbering, e.g. "11 (a)"
  normalizedKey: string; // normalized for matching, e.g. "11a"
  text: string;
  page: number; // 1-indexed page within the question paper
  bbox: BBox;
  order: number; // printed order index
}

export interface AnswerBlock {
  id: string; // stable id, e.g. "a-3"
  detectedLabel: string | null; // label the student wrote, if any, raw form
  normalizedLabel: string | null; // normalized form for matching
  labelConfidence: "high" | "low" | null;
  labelCropDataUrl?: string | null;
  text: string; // transcribed/summarized handwritten text
  page: number; // 1-indexed page within the answer sheet
  bbox: BBox;
  continuesOnPage: number | null; // set if this answer continues on another page
  continuesBBox: BBox | null;
}

export type MappingStatus = "matched" | "unanswered" | "unmapped";

export interface Mapping {
  question: Question | null; // null only for "unmapped" entries
  answer: AnswerBlock | null; // null only for "unanswered" entries
  status: MappingStatus;
  matchConfidence: "label-high" | "label-low" | "semantic" | "none";
}

export interface GradeResult {
  score: number;
  maxScore: number;
  correct: boolean | "partial";
  feedback: string;
}

export interface PageImage {
  page: number;
  dataUrl: string; // base64 image data URL for one rendered page
}

import type { Question, AnswerBlock, Mapping } from "./types";
import { readCroppedLabelsBatch, getSemanticFitsBatch } from "./gemini";

/** Normalizes "11 (a)", "Q11a)", "11-a", "11.a" etc all down to "11a" for robust matching. */
export function normalizeLabel(raw: string | null): string | null {
  if (!raw) return null;
  return raw
    .toLowerCase()
    .replace(/^q\.?/, "")
    .replace(/[().\-\s]/g, "")
    .trim() || null;
}

export function attachIds(
  rawQuestions: Omit<Question, "id" | "normalizedKey" | "order">[]
): Question[] {
  return rawQuestions.map((q, i) => ({
    ...q,
    id: `q-${i}-${normalizeLabel(q.number) ?? i}`,
    normalizedKey: normalizeLabel(q.number) ?? `idx${i}`,
    order: i,
  }));
}

export function attachAnswerIds(
  rawAnswers: Omit<AnswerBlock, "id" | "normalizedLabel">[]
): AnswerBlock[] {
  return rawAnswers.map((a, i) => ({
    ...a,
    id: `a-${i}`,
    normalizedLabel: normalizeLabel(a.detectedLabel),
  }));
}

export function splitEmbeddedAnswers(
  rawAnswers: Omit<AnswerBlock, "id" | "normalizedLabel">[]
): Omit<AnswerBlock, "id" | "normalizedLabel">[] {
  const resultList: Omit<AnswerBlock, "id" | "normalizedLabel">[] = [];
  const embeddedLabelRegex = /(?:\r?\n|\s+)((?:q(?:uestion)?\.?\s*)?\d+\s*\(?[a-z]\)?|\d+\s*[.)]\s*[a-z]?\s*[.)]?|[a-z]\s*[.)])(?=\s+)/i;

  for (const block of rawAnswers) {
    let currentBlock = block;
    
    while (true) {
      const text = currentBlock.text;
      const match = text.match(embeddedLabelRegex);
      
      if (match && match.index !== undefined && match.index > 15) {
        const splitIdx = match.index;
        const matchedLabelText = match[1];
        
        const text1 = text.substring(0, splitIdx).trim();
        const text2 = text.substring(splitIdx).trim();

        const len1 = text1.length;
        const len2 = text2.length;
        const totalLen = len1 + len2 || 1;
        
        const h1 = currentBlock.bbox.h * (len1 / totalLen);
        const h2 = currentBlock.bbox.h * (len2 / totalLen);

        console.log(`[Defensive Split] Splitting block with label "${matchedLabelText}"`);
        console.log(`  - Part 1: "${text1.slice(0, 60)}..."`);
        console.log(`  - Part 2: "${text2.slice(0, 60)}..."`);

        const block1: Omit<AnswerBlock, "id" | "normalizedLabel"> = {
          ...currentBlock,
          text: text1,
          bbox: {
            x: currentBlock.bbox.x,
            y: currentBlock.bbox.y,
            w: currentBlock.bbox.w,
            h: h1
          }
        };

        const block2: Omit<AnswerBlock, "id" | "normalizedLabel"> = {
          ...currentBlock,
          detectedLabel: matchedLabelText,
          labelConfidence: "high",
          text: text2,
          bbox: {
            x: currentBlock.bbox.x,
            y: currentBlock.bbox.y + h1,
            w: currentBlock.bbox.w,
            h: h2
          }
        };

        resultList.push(block1);
        currentBlock = block2;
      } else {
        resultList.push(currentBlock);
        break;
      }
    }
  }
  return resultList;
}

/**
 * Maps answers to questions.
 * Uses a global assignment step sorted by confidence tiers (Tier 1 Agreement -> Tier 2 Semantic Fit -> Tier 3 Label Match)
 * to avoid greedy sequential ordering biases.
 */
export async function mapAnswersToQuestions(
  questions: Question[],
  answers: AnswerBlock[]
): Promise<{ mappings: Mapping[]; models: { croppedModel: string; semanticModel: string } }> {
  const mappings: Mapping[] = [];
  const matchedQuestionIds = new Set<string>();
  const matchedAnswerIds = new Set<string>();

  // 1. Read cropped labels from crops in batch
  const blocksWithCrops = answers
    .filter((a) => a.labelCropDataUrl)
    .map((a) => ({ id: a.id, labelCropDataUrl: a.labelCropDataUrl! }));

  const { data: croppedResults, model: croppedModel } = await readCroppedLabelsBatch(blocksWithCrops);
  const croppedLabelMap = new Map<string, string | null>();
  for (const a of answers) croppedLabelMap.set(a.id, null);
  for (const item of croppedResults) {
    croppedLabelMap.set(item.blockId, item.label);
  }

  // 2. Fetch the best comparative content fit for all answers in batch
  const candidateQuestionsList = questions.map((q) => ({ number: q.number, text: q.text }));
  const { data: semanticResults, model: semanticModel } = await getSemanticFitsBatch(
    answers.map((a) => ({ id: a.id, text: a.text })),
    candidateQuestionsList
  );
  const semanticFitMap = new Map<string, string | null>();
  for (const a of answers) semanticFitMap.set(a.id, null);
  for (const item of semanticResults) {
    semanticFitMap.set(item.blockId, item.bestFit);
  }

  // 3. Build list of potential matches and sort them by confidence tier
  const potentialMatches: {
    q: Question;
    a: AnswerBlock;
    tier: number;
    cropped: string | null;
    semantic: string | null;
    confidence: "label-high" | "label-low" | "semantic";
  }[] = [];

  for (const a of answers) {
    const cropped = croppedLabelMap.get(a.id) ?? null;
    const normCropped = normalizeLabel(cropped);
    const semantic = semanticFitMap.get(a.id) ?? null;
    const normSemantic = normalizeLabel(semantic);

    for (const q of questions) {
      const isCroppedLabelMatch = normCropped && normCropped === q.normalizedKey;
      const isSemanticFitMatch = normSemantic && normSemantic === q.normalizedKey;

      if (isCroppedLabelMatch && isSemanticFitMatch) {
        potentialMatches.push({ q, a, tier: 1, cropped, semantic, confidence: "label-high" });
      } else if (isSemanticFitMatch) {
        potentialMatches.push({ q, a, tier: 2, cropped, semantic, confidence: "semantic" });
      } else if (isCroppedLabelMatch) {
        potentialMatches.push({ q, a, tier: 3, cropped, semantic, confidence: "label-low" });
      }
    }
  }

  // Sort by tier ascending (Tier 1 first, then Tier 2, then Tier 3)
  potentialMatches.sort((m1, m2) => m1.tier - m2.tier);

  // 4. Global Assignment step
  for (const match of potentialMatches) {
    const { q, a, tier, cropped, semantic, confidence } = match;
    if (matchedQuestionIds.has(q.id) || matchedAnswerIds.has(a.id)) {
      continue;
    }

    mappings.push({ question: q, answer: a, status: "matched", matchConfidence: confidence });
    matchedQuestionIds.add(q.id);
    matchedAnswerIds.add(a.id);

    console.log(`[Mapping Decision] Question: Q${q.number}, Answer: ${a.id}`);
    console.log(`  - Cropped Label Read: "${cropped}" (normalized: "${normalizeLabel(cropped)}")`);
    console.log(`  - Best Semantic Fit: "${semantic}" (normalized: "${normalizeLabel(semantic)}")`);
    console.log(`  - Match Rule: Tier ${tier} (${confidence})`);
  }

  // 5. Leftover questions: unanswered
  for (const q of questions) {
    if (!matchedQuestionIds.has(q.id)) {
      mappings.push({ question: q, answer: null, status: "unanswered", matchConfidence: "none" });
      console.log(`[Mapping Decision] Question: Q${q.number} remains unanswered.`);
    }
  }

  // 6. Leftover answers: unmapped
  for (const a of answers) {
    if (!matchedAnswerIds.has(a.id)) {
      mappings.push({ question: null, answer: a, status: "unmapped", matchConfidence: "none" });
      console.log(`[Mapping Decision] Answer Block ${a.id} remains unmapped.`);
    }
  }

  return {
    mappings,
    models: {
      croppedModel,
      semanticModel,
    }
  };
}

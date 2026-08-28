import { GoogleGenerativeAI } from "@google/generative-ai";
import type { PageImage, Question, AnswerBlock } from "./types";

const MODEL_CANDIDATES = ["gemini-3.6-flash", "gemini-3.7-flash", "gemini-3-flash"];
let lastWorkingModelIndex = 0;

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not set. Get a free key at https://aistudio.google.com/apikey and add it to .env.local"
    );
  }
  return new GoogleGenerativeAI(apiKey);
}

async function callGroqAPI(
  model: string,
  messages: any[],
  jsonMode = false
): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey || apiKey === "your_groq_key_here") {
    throw new Error("GROQ_API_KEY is not set or invalid.");
  }
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.1,
      response_format: jsonMode ? { type: "json_object" } : undefined
    })
  });
  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Groq API error (${response.status}): ${errorBody}`);
  }
  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  if (content === undefined || content === null) {
    throw new Error("Groq API returned an empty response choices.");
  }
  return content;
}

async function callTextWithFallback<T>(
  functionName: string,
  prompt: string,
  parser: (raw: string) => T,
  jsonMode = false
): Promise<{ data: T; model: string }> {
  const messages = [{ role: "user", content: prompt }];
  
  // 1. Try openai/gpt-oss-120b
  const startTime1 = performance.now();
  try {
    const result = await callGroqAPI("openai/gpt-oss-120b", messages, jsonMode);
    const duration = performance.now() - startTime1;
    console.log(`[groq] ${functionName} used openai/gpt-oss-120b in ${duration.toFixed(0)}ms`);
    return { data: parser(result), model: "openai/gpt-oss-120b" };
  } catch (error1: any) {
    console.warn(`[groq] ${functionName} failed with openai/gpt-oss-120b: ${error1?.message || error1}. Trying fallback openai/gpt-oss-20b...`);
    
    // 2. Try openai/gpt-oss-20b
    const startTime2 = performance.now();
    try {
      const result = await callGroqAPI("openai/gpt-oss-20b", messages, jsonMode);
      const duration = performance.now() - startTime2;
      console.log(`[groq] ${functionName} used openai/gpt-oss-20b in ${duration.toFixed(0)}ms`);
      return { data: parser(result), model: "openai/gpt-oss-20b" };
    } catch (error2: any) {
      console.warn(`[groq] ${functionName} failed with openai/gpt-oss-20b: ${error2?.message || error2}. Falling back to Gemini...`);
      
      // 3. Fall back to Gemini
      return callWithRetry(functionName, async (geminiModel) => {
        const client = getClient();
        const model = client.getGenerativeModel({
          model: geminiModel,
          generationConfig: { 
            maxOutputTokens: 2048, 
            temperature: 0.1,
            ...(jsonMode ? { responseMimeType: "application/json" } : {})
          }
        });
        const result = await model.generateContent(prompt);
        return parser(result.response.text());
      });
    }
  }
}

function imagePart(dataUrl: string) {
  const match = dataUrl.match(/^data:(image\/\w+);base64,(.*)$/);
  if (!match) throw new Error("Invalid image data URL");
  return { inlineData: { mimeType: match[1], data: match[2] } };
}

/** Strips ```json fences etc, extracts the JSON portion if wrapped in prose, then parses. Throws with the raw text on failure. */
function parseJson<T>(raw: string): T {
  let cleaned = raw.trim();
  
  // Extract JSON structure if wrapped in conversational text
  const firstBracket = Math.min(
    cleaned.indexOf("[") === -1 ? Infinity : cleaned.indexOf("["),
    cleaned.indexOf("{") === -1 ? Infinity : cleaned.indexOf("{")
  );
  const lastBracket = Math.max(
    cleaned.lastIndexOf("]"),
    cleaned.lastIndexOf("}")
  );
  
  if (firstBracket !== Infinity && lastBracket !== -1 && lastBracket > firstBracket) {
    cleaned = cleaned.slice(firstBracket, lastBracket + 1);
  }
  
  cleaned = cleaned.replace(/```json/gi, "").replace(/```/g, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch (e) {
    throw new Error(`Failed to parse model JSON output: ${cleaned.slice(0, 500)}`);
  }
}

const QUESTION_EXTRACTION_PROMPT = `You are analyzing a scanned question paper. The images given are the pages, in order, page 1 first.

Extract EVERY question in the exact printed order. Rules:
- If a question has labelled sub-parts (e.g. "11 (a)", "11 (b)", "Q3.i", "Q3.ii"), treat EACH sub-part as its own separate entry — do not merge them.
- Preserve the ORIGINAL printed numbering exactly as written (e.g. "11 (a)", not "11a").
- "text" should be the full question text (include sub-instructions, options for MCQs, marks if shown).
- "bbox" must be the normalized bounding box (values 0 to 1, fraction of page width/height) tightly around that question's text block on its page.
- "page" is the 1-indexed page number this question appears on (1 = first image given).

Return ONLY a JSON array, no prose, no markdown fences, matching this shape:
[
  { "number": "11 (a)", "text": "...", "page": 2, "bbox": { "x": 0.1, "y": 0.2, "w": 0.8, "h": 0.05 } }
]`;

const ANSWER_EXTRACTION_PROMPT = `You are analyzing a scanned handwritten student answer sheet. The images given are the pages, in order, page 1 first.

Identify every distinct contiguous block of handwriting (an "answer block"). For each block:
- "detectedLabel": if the student wrote a question number/label near or at the start of the block (e.g. "11 a)", "Q3", "3."), extract it. If no label is visible, use null.
- "labelConfidence": "high" or "low". Set to "high" only if you are confident that the label is clearly legible and corresponds to a question number. Otherwise, or if no label is detected, use "low".
- "text": a concise transcription/summary of the handwritten content in that block. Transcriptions should be concise — capture the key content and structure of the handwritten answer, not a word-for-word verbatim transcription of every sentence. Long answers should be summarized rather than fully transcribed. This directly reduces output tokens for the blocks that matter most.
- "page" / "bbox": normalized bounding box (0 to 1) tightly around the block on its page. "page" is 1-indexed.
- "continuesOnPage" / "continuesBBox": if this exact same answer visibly continues onto a later page (e.g. "continued on next page", or content clearly picks up again), set these to point at that continuation block. Otherwise both null.

CRITICAL RULE FOR BLOCK DIVISION:
Whenever a new question label appears anywhere in the handwriting — even mid-block, even with no blank line or visual gap separating it from the preceding text — that label marks the start of a brand-new answer block. Never merge content before a label with content after a label into a single block, regardless of how visually contiguous they look.
Example: if the handwriting reads "...manages unused objects. 2 b) Runtime Data Areas: Heaps...", the correct output is two blocks — one ending at "...manages unused objects." (detectedLabel: null), and a new one starting at "2 b) Runtime Data Areas: Heaps..." (detectedLabel: "2 b)").

Blocks with no discernible label are still important — include them, they may be answers to a question that the student forgot to number, or stray/irrelevant writing.

Return ONLY a JSON array, no prose, no markdown fences, matching this shape:
[
  { "detectedLabel": "11 a)", "labelConfidence": "high", "text": "...", "page": 1, "bbox": { "x": 0.1, "y": 0.15, "w": 0.85, "h": 0.12 }, "continuesOnPage": null, "continuesBBox": null }
]`;

async function callWithRetry<T>(
  functionName: string,
  fn: (modelName: string) => Promise<T>,
  retries = 3,
  delayMs = 1500,
  attemptIndex = lastWorkingModelIndex,
  groqVisionFallbackFn?: () => Promise<T>
): Promise<{ data: T; model: string }> {
  const currentModel = MODEL_CANDIDATES[attemptIndex];
  const startTime = performance.now();
  try {
    const result = await fn(currentModel);
    const endTime = performance.now();
    const durationMs = endTime - startTime;
    lastWorkingModelIndex = attemptIndex;
    console.log(`[gemini] ${functionName} used ${currentModel} in ${durationMs.toFixed(0)}ms`);
    return { data: result, model: currentModel };
  } catch (error: any) {
    const errText = (error?.message || "") + (error?.stack || "") + JSON.stringify(error || {});

    // Check for 404 Model Not Found specifically
    const is404 =
      error?.status === 404 ||
      errText.includes("404") ||
      errText.includes("NOT_FOUND") ||
      errText.toLowerCase().includes("model not found") ||
      errText.toLowerCase().includes("not found");

    if (is404 && attemptIndex < MODEL_CANDIDATES.length - 1) {
      const nextIndex = attemptIndex + 1;
      lastWorkingModelIndex = nextIndex;
      const nextModel = MODEL_CANDIDATES[nextIndex];
      console.warn(
        `[gemini] Model ${currentModel} not available (404). Falling back to ${nextModel} immediately...`
      );
      return callWithRetry(functionName, fn, 3, 1500, nextIndex, groqVisionFallbackFn);
    }

    // Daily-quota exhaustion check
    const isDailyQuotaExhausted =
      errText.toLowerCase().includes("perday") ||
      errText.toLowerCase().includes("per day") ||
      (errText.includes("429") && errText.includes("RESOURCE_EXHAUSTED") && errText.toLowerCase().includes("day"));

    if (isDailyQuotaExhausted) {
      if (groqVisionFallbackFn) {
        console.warn("Using Groq qwen3.6-27b vision fallback — Gemini unavailable (Daily quota exceeded)");
        try {
          const startTimeGroq = performance.now();
          const result = await groqVisionFallbackFn();
          const duration = performance.now() - startTimeGroq;
          console.log(`[groq] ${functionName} fallback used qwen/qwen3.6-27b in ${duration.toFixed(0)}ms`);
          return { data: result, model: "qwen/qwen3.6-27b" };
        } catch (groqErr: any) {
          console.error(`[groq] Vision fallback to qwen/qwen3.6-27b failed: ${groqErr?.message || groqErr}`);
        }
      }
      throw new Error("Daily API quota reached — try again in 5 minutes or use a different API key");
    }

    const isRetryable =
      error?.status === 503 ||
      error?.status === 429 ||
      error?.message?.includes("503") ||
      error?.message?.includes("429") ||
      error?.message?.includes("Service Unavailable") ||
      error?.message?.includes("Too Many Requests") ||
      error?.message?.includes("high demand");

    if (retries > 0 && isRetryable) {
      let parsedDelayMs: number | null = null;
      try {
        const rawDetails = error?.errorDetails || error?.details;
        if (Array.isArray(rawDetails)) {
          for (const detail of rawDetails) {
            if (detail?.retryDelay) {
              const match = detail.retryDelay.match(/^([\d.]+)\s*s$/i);
              if (match) parsedDelayMs = parseFloat(match[1]) * 1000;
            }
          }
        }
        if (!parsedDelayMs && error?.message) {
          const jsonMatch = error.message.match(/({[\s\S]*})/);
          if (jsonMatch) {
            const parsedErr = JSON.parse(jsonMatch[1]);
            const details = parsedErr?.error?.details;
            if (Array.isArray(details)) {
              for (const detail of details) {
                if (detail?.retryDelay) {
                  const match = detail.retryDelay.match(/^([\d.]+)\s*s$/i);
                  if (match) parsedDelayMs = parseFloat(match[1]) * 1000;
                }
              }
            }
          }
        }
      } catch (e) {
        // Ignored
      }

      const actualDelayMs = parsedDelayMs !== null ? parsedDelayMs : delayMs;
      console.warn(
        `[gemini] ${functionName} with ${currentModel} failed (${error?.status || error?.message}). Retrying in ${actualDelayMs}ms... (${retries} retries left)`
      );
      await new Promise((resolve) => setTimeout(resolve, actualDelayMs));
      return callWithRetry(functionName, fn, retries - 1, actualDelayMs * 2, attemptIndex, groqVisionFallbackFn);
    }

    // Try Groq vision fallback if Gemini totally failed after retries
    if (groqVisionFallbackFn) {
      console.warn(`Using Groq qwen3.6-27b vision fallback — Gemini unavailable (Persistent error: ${error?.message || error})`);
      try {
        const startTimeGroq = performance.now();
        const result = await groqVisionFallbackFn();
        const duration = performance.now() - startTimeGroq;
        console.log(`[groq] ${functionName} fallback used qwen/qwen3.6-27b in ${duration.toFixed(0)}ms`);
        return { data: result, model: "qwen/qwen3.6-27b" };
      } catch (groqErr: any) {
        console.error(`[groq] Vision fallback to qwen/qwen3.6-27b failed: ${groqErr?.message || groqErr}`);
      }
    }

    throw error;
  }
}

export async function extractQuestions(pages: PageImage[]): Promise<{ data: Omit<Question, "id" | "normalizedKey" | "order">[]; model: string }> {
  const parts = pages.map((p) => imagePart(p.dataUrl));
  
  const fnGemini = async (modelName: string) => {
    const client = getClient();
    const model = client.getGenerativeModel({
      model: modelName,
      generationConfig: { maxOutputTokens: 8192, temperature: 0.1, responseMimeType: "application/json" }
    });
    const result = await model.generateContent([QUESTION_EXTRACTION_PROMPT, ...parts]);
    return parseJson<Omit<Question, "id" | "normalizedKey" | "order">[]>(result.response.text());
  };

  const fnGroq = async () => {
    const content: any[] = [
      { type: "text", text: QUESTION_EXTRACTION_PROMPT }
    ];
    for (const page of pages) {
      content.push({
        type: "image_url",
        image_url: { url: page.dataUrl }
      });
    }
    const raw = await callGroqAPI("qwen/qwen3.6-27b", [{ role: "user", content }], true);
    return parseJson<Omit<Question, "id" | "normalizedKey" | "order">[]>(raw);
  };

  return callWithRetry("extractQuestions", fnGemini, 3, 1500, lastWorkingModelIndex, fnGroq);
}

export async function extractAnswers(
  pages: PageImage[],
  questionNumbers: string[]
): Promise<{ data: Omit<AnswerBlock, "id" | "normalizedLabel">[]; model: string }> {
  const parts = pages.map((p) => imagePart(p.dataUrl));
  const validNumbersStr = questionNumbers.map(n => `"${n}"`).join(", ");
  const customPrompt = `${ANSWER_EXTRACTION_PROMPT}

CRITICAL RULES FOR LABEL EXTRACTION:
- The list of valid question numbers from the question paper is: [${validNumbersStr}].
- For each block, extract the "detectedLabel" and report it ONLY if it corresponds to one of the valid question numbers.
- If the student wrote a label that does not match any of these valid question numbers, or if the handwritten numeral is ambiguous/illegible, set "detectedLabel" to null and "labelConfidence" to "low". Do not guess or report invalid labels.
- For each block, also determine the "labelConfidence":
  - Set it to "high" only if the label is clearly legible and unambiguously matches one of the valid question numbers [${validNumbersStr}].
  - Set it to "low" if there is any ambiguity, confusion, or doubt about the handwritten label, or if no label is present (if no label is present, "detectedLabel" is null and "labelConfidence" is "low").
`;

  const fnGemini = async (modelName: string) => {
    const client = getClient();
    const model = client.getGenerativeModel({
      model: modelName,
      generationConfig: { maxOutputTokens: 8192, temperature: 0.1, responseMimeType: "application/json" }
    });
    const result = await model.generateContent([customPrompt, ...parts]);
    return parseJson<Omit<AnswerBlock, "id" | "normalizedLabel">[]>(result.response.text());
  };

  const fnGroq = async () => {
    const content: any[] = [
      { type: "text", text: customPrompt }
    ];
    for (const page of pages) {
      content.push({
        type: "image_url",
        image_url: { url: page.dataUrl }
      });
    }
    const raw = await callGroqAPI("qwen/qwen3.6-27b", [{ role: "user", content }], true);
    return parseJson<Omit<AnswerBlock, "id" | "normalizedLabel">[]>(raw);
  };

  return callWithRetry("extractAnswers", fnGemini, 3, 1500, lastWorkingModelIndex, fnGroq);
}

/** Fallback semantic match for an unlabeled or uncertainly labeled answer block against remaining unmatched questions. Returns the best question number or null. */
export async function semanticMatch(
  answerText: string,
  candidateQuestions: { number: string; text: string }[],
  labelHint?: string | null
): Promise<{ data: string | null; model: string }> {
  if (candidateQuestions.length === 0) return { data: null, model: "none" };
  const hintText = labelHint
    ? `\nThe student wrote a handwritten label that was read as: "${labelHint}" (note: this might be misread or incorrect, treat it only as a hint).\n`
    : "";

  const prompt = `A student answer block reads:
"""${answerText}"""
${hintText}
Which of these questions (if any) does it most plausibly answer? Reply with ONLY the exact "number" string of the best match, or the word NONE if none plausibly match.

Questions:
${candidateQuestions.map((q) => `${q.number}: ${q.text}`).join("\n")}`;

  const { data: text, model: modelName } = await callTextWithFallback(
    "semanticMatch",
    prompt,
    (raw) => raw.trim(),
    false
  );

  if (/^none$/i.test(text)) return { data: null, model: modelName };
  const found = candidateQuestions.find((q) => text.includes(q.number));
  return { data: found ? found.number : null, model: modelName };
}

export async function gradeAnswer(
  questionText: string,
  answerText: string
): Promise<{ data: { score: number; maxScore: number; correct: boolean | "partial"; feedback: string }; model: string }> {
  const prompt = `Question: """${questionText}"""
Student answer: """${answerText}"""

Grade this out of 10. Return ONLY JSON, no prose: { "score": number, "maxScore": 10, "correct": true|false|"partial", "feedback": "one or two sentence feedback" }`;

  return callTextWithFallback(
    "gradeAnswer",
    prompt,
    (raw) => parseJson<{ score: number; maxScore: number; correct: boolean | "partial"; feedback: string }>(raw),
    true
  );
}

export async function readCroppedLabel(cropDataUrl: string): Promise<{ data: string | null; model: string }> {
  const part = imagePart(cropDataUrl);
  const prompt = "What number or label, if any, is handwritten at the very start of this text block? Reply with only the label or NONE.";
  
  const fnGemini = async (modelName: string) => {
    const client = getClient();
    const model = client.getGenerativeModel({
      model: modelName,
      generationConfig: { maxOutputTokens: 256, temperature: 0.1 }
    });
    const result = await model.generateContent([prompt, part]);
    return result.response.text().trim();
  };

  const fnGroq = async () => {
    const content: any[] = [
      { type: "text", text: prompt },
      { type: "image_url", image_url: { url: cropDataUrl } }
    ];
    const raw = await callGroqAPI("qwen/qwen3.6-27b", [{ role: "user", content }], false);
    return raw.trim();
  };

  const { data: text, model: modelName } = await callWithRetry(
    "readCroppedLabel",
    fnGemini,
    3,
    1500,
    lastWorkingModelIndex,
    fnGroq
  );

  if (/^none$/i.test(text)) return { data: null, model: modelName };
  return { data: text, model: modelName };
}

export async function getBestSemanticFit(
  answerText: string,
  candidateQuestions: { number: string; text: string }[]
): Promise<{ data: string | null; model: string }> {
  if (candidateQuestions.length === 0) return { data: null, model: "none" };
  const prompt = `A student answer block reads:
"""${answerText}"""

Which of these questions is this answer the single best fit for? Reply with ONLY the exact question "number" string of the best fit, or the word NONE if none are a fit.

Questions:
${candidateQuestions.map((q) => `${q.number}: ${q.text}`).join("\n")}`;

  const { data: text, model: modelName } = await callTextWithFallback(
    "getBestSemanticFit",
    prompt,
    (raw) => raw.trim(),
    false
  );

  if (/^none$/i.test(text)) return { data: null, model: modelName };
  const found = candidateQuestions.find((q) => text.includes(q.number));
  return { data: found ? found.number : null, model: modelName };
}

export async function readCroppedLabelsBatch(
  blocks: { id: string; labelCropDataUrl: string }[]
): Promise<{ data: { blockId: string; label: string | null }[]; model: string }> {
  if (blocks.length === 0) return { data: [], model: "none" };
  const parts = blocks.map((b) => imagePart(b.labelCropDataUrl));

  const prompt = `You are analyzing cropped handwritten labels from student answer sheets.
Each of the attached images corresponds to a student answer block. The images are provided in sequence (Image 1, Image 2, etc.), which match the following answer block IDs in order:
${blocks.map((b, i) => `Image ${i + 1}: Block ID "${b.id}"`).join("\n")}

For each image, identify what number or label (e.g. "11 (a)", "Q2", "3") is handwritten. If no label is visible or it is completely illegible, use the word "NONE".

Return ONLY a JSON array, with no other prose or markdown, matching this shape:
[
  { "blockId": "block_id_here", "label": "extracted_label_or_NONE" }
]`;

  const fnGemini = async (modelName: string) => {
    const client = getClient();
    const model = client.getGenerativeModel({
      model: modelName,
      generationConfig: { maxOutputTokens: 8192, temperature: 0.1, responseMimeType: "application/json" }
    });
    const result = await model.generateContent([prompt, ...parts]);
    return parseJson<{ blockId: string; label: string }[]>(result.response.text());
  };

  const fnGroq = async () => {
    const content: any[] = [
      { type: "text", text: prompt }
    ];
    for (const b of blocks) {
      content.push({
        type: "image_url",
        image_url: { url: b.labelCropDataUrl }
      });
    }
    const raw = await callGroqAPI("qwen/qwen3.6-27b", [{ role: "user", content }], true);
    return parseJson<{ blockId: string; label: string }[]>(raw);
  };

  const { data: parsedData, model: modelName } = await callWithRetry(
    "readCroppedLabelsBatch",
    fnGemini,
    3,
    1500,
    lastWorkingModelIndex,
    fnGroq
  );

  return {
    data: parsedData.map((item) => ({
      blockId: item.blockId,
      label: item.label === "NONE" ? null : item.label,
    })),
    model: modelName
  };
}

export async function getSemanticFitsBatch(
  answers: { id: string; text: string }[],
  questions: { number: string; text: string }[]
): Promise<{ data: { blockId: string; bestFit: string | null }[]; model: string }> {
  if (answers.length === 0 || questions.length === 0) return { data: [], model: "none" };

  const prompt = `You are mapping student handwritten answers to the questions from a question paper based on semantic content fit.

Questions from the paper:
${questions.map((q) => `- Question Number: "${q.number}"\n  Question Text: "${q.text}"`).join("\n\n")}

Student Answer Blocks:
${answers.map((a) => `- Answer Block ID: "${a.id}"\n  Answer Text: "${a.text}"`).join("\n\n")}

For each student Answer Block, determine which single Question Number it is the best fit for. If it does not fit any question plausibly, use "NONE".

Return ONLY a JSON array, with no other prose or markdown, matching this shape:
[
  { "blockId": "block_id_here", "bestFit": "question_number_or_NONE" }
]`;

  const { data: parsedData, model: modelName } = await callTextWithFallback(
    "getSemanticFitsBatch",
    prompt,
    (raw) => parseJson<{ blockId: string; bestFit: string }[]>(raw),
    true
  );

  return {
    data: parsedData.map((item) => ({
      blockId: item.blockId,
      bestFit: item.bestFit === "NONE" ? null : item.bestFit,
    })),
    model: modelName
  };
}

export async function checkContinuation(
  crop1: string,
  crop2: string
): Promise<{ data: boolean; model: string }> {
  const part1 = imagePart(crop1);
  const part2 = imagePart(crop2);
  const prompt = "Does the second image continue the same handwritten answer as the first? Answer YES or NO.";

  const fnGemini = async (modelName: string) => {
    const client = getClient();
    const model = client.getGenerativeModel({
      model: modelName,
      generationConfig: { maxOutputTokens: 10, temperature: 0.1 }
    });
    const result = await model.generateContent([prompt, part1, part2]);
    return result.response.text().trim();
  };

  const fnGroq = async () => {
    const content: any[] = [
      { type: "text", text: prompt },
      { type: "image_url", image_url: { url: crop1 } },
      { type: "image_url", image_url: { url: crop2 } }
    ];
    const raw = await callGroqAPI("qwen/qwen3.6-27b", [{ role: "user", content }], false);
    return raw.trim();
  };

  const { data: text, model: modelName } = await callWithRetry(
    "checkContinuation",
    fnGemini,
    3,
    1500,
    lastWorkingModelIndex,
    fnGroq
  );

  return {
    data: text.toUpperCase().includes("YES"),
    model: modelName
  };
}

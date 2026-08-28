"use client";

import "./polyfill";
import type { PageImage, BBox } from "./types";

// pdfjs-dist needs its worker set up; use the bundled worker via CDN-free local import.
async function getPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();
  return pdfjs;
}

/** Converts every file (PDF or image) into an ordered array of page images (data URLs), at a fixed render scale. */
export async function filesToPageImages(files: File[]): Promise<PageImage[]> {
  const pages: PageImage[] = [];
  let pageCounter = 1;

  for (const file of files) {
    if (file.type === "application/pdf") {
      const pdfjs = await getPdfjs();
      const buffer = await file.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: buffer }).promise;
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const nativeViewport = page.getViewport({ scale: 1 });
        const longestEdge = Math.max(nativeViewport.width, nativeViewport.height);
        const maxLongestEdge = 1600;
        const scale = longestEdge > 0 ? Math.min(2, maxLongestEdge / longestEdge) : 2;
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext("2d")!;
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        pages.push({ page: pageCounter++, dataUrl: canvas.toDataURL("image/png") });
      }
    } else if (file.type.startsWith("image/")) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      pages.push({ page: pageCounter++, dataUrl });
    } else {
      throw new Error(`Unsupported file type: ${file.type || file.name}`);
    }
  }

  return pages;
}

export async function cropLabel(
  pageDataUrl: string,
  bbox: BBox
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve("");
          return;
        }

        const imgW = img.width;
        const imgH = img.height;

        // Crop region around the top-left of the bbox (with safety buffers)
        const startX = Math.max(0, bbox.x - 0.02);
        const startY = Math.max(0, bbox.y - 0.02);
        const endX = Math.min(1, bbox.x + Math.max(0.08, Math.min(bbox.w * 0.5, 0.20)));
        const endY = Math.min(1, bbox.y + Math.max(0.05, Math.min(bbox.h * 0.6, 0.12)));

        const cropX = startX * imgW;
        const cropY = startY * imgH;
        const cropW = (endX - startX) * imgW;
        const cropH = (endY - startY) * imgH;

        canvas.width = cropW;
        canvas.height = cropH;

        ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
        resolve(canvas.toDataURL("image/png"));
      } catch (err) {
        console.error("Error cropping image:", err);
        resolve("");
      }
    };
    img.onerror = () => resolve("");
    img.src = pageDataUrl;
  });
}

export async function cropBBox(
  pageDataUrl: string,
  bbox: BBox
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve("");
          return;
        }
        const imgW = img.width;
        const imgH = img.height;
        const cropX = bbox.x * imgW;
        const cropY = bbox.y * imgH;
        const cropW = bbox.w * imgW;
        const cropH = bbox.h * imgH;

        canvas.width = cropW;
        canvas.height = cropH;

        ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
        resolve(canvas.toDataURL("image/png"));
      } catch (err) {
        console.error("Error cropping bbox:", err);
        resolve("");
      }
    };
    img.onerror = () => resolve("");
    img.src = pageDataUrl;
  });
}

import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { PDFDocument, degrees } from "pdf-lib";
import type { PageRef } from "./model";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

interface Loaded {
  bytes: Uint8Array;
  render: pdfjs.PDFDocumentProxy;
  task: pdfjs.PDFDocumentLoadingTask;
  edit: PDFDocument;
}

/** Loaded documents, kept outside React state since they are large and not serialisable. */
const docs = new Map<string, Loaded>();

export class EncryptedPdfError extends Error {}

export async function loadPdf(id: string, bytes: Uint8Array): Promise<number> {
  let edit: PDFDocument;
  try {
    edit = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (e) {
    if (e instanceof Error && e.name === "EncryptedPDFError") throw new EncryptedPdfError("This PDF is password-protected");
    throw e;
  }
  // pdf.js transfers the buffer to its worker, so give it a copy.
  const task = pdfjs.getDocument({ data: bytes.slice() });
  const render = await task.promise;
  docs.set(id, { bytes, render, task, edit });
  return edit.getPageCount();
}

export function unloadPdf(id: string) {
  docs.get(id)?.task.destroy();
  docs.delete(id);
  for (const key of thumbCache.keys()) if (key.startsWith(id + ":")) {
    URL.revokeObjectURL(thumbCache.get(key)!);
    thumbCache.delete(key);
  }
}

const thumbCache = new Map<string, string>();

/** Renders a page thumbnail and returns an object URL (cached). Width is in CSS pixels. */
export async function renderThumbnail(docId: string, pageIndex: number, rotation: number, width: number): Promise<string> {
  const key = `${docId}:${pageIndex}:${rotation}:${width}`;
  const cached = thumbCache.get(key);
  if (cached) return cached;
  const doc = docs.get(docId);
  if (!doc) throw new Error("Document not loaded");
  const page = await doc.render.getPage(pageIndex + 1);
  const base = page.getViewport({ scale: 1, rotation: page.rotate + rotation });
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const viewport = page.getViewport({ scale: (width * dpr) / base.width, rotation: page.rotate + rotation });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({ canvas, viewport }).promise;
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("toBlob failed"))), "image/png"));
  const url = URL.createObjectURL(blob);
  thumbCache.set(key, url);
  return url;
}

/** Builds the merged PDF from the page list (removed pages already filtered out). */
export async function mergePages(pages: PageRef[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const ref of pages) {
    const src = docs.get(ref.docId);
    if (!src) throw new Error("Document not loaded");
    const [copied] = await out.copyPages(src.edit, [ref.pageIndex]);
    if (ref.rotation) copied.setRotation(degrees((copied.getRotation().angle + ref.rotation) % 360));
    out.addPage(copied);
  }
  return out.save();
}

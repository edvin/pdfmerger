import type { PDFDocument } from "pdf-lib";
import { inspectPdf } from "./inspect";
import { decryptPdf, readPdf, type OpenError } from "./native";

export type OpenResult =
  | { status: "ok"; bytes: Uint8Array; doc: PDFDocument }
  | { status: "locked" }
  | { status: "wrongPassword" }
  | { status: "error"; reason: string };

const isOpenError = (e: unknown): e is OpenError => typeof e === "object" && e !== null && "kind" in e;

export function describeError(e: unknown): string {
  if (!isOpenError(e)) return "couldn't be opened";
  switch (e.kind) {
    case "notFound":
      return "was moved or deleted";
    case "permissionDenied":
      return "can't be read (permission denied)";
    case "io":
      return `couldn't be read (${e.message})`;
    case "damaged":
      return "is damaged and can't be opened";
    case "invalidPassword":
      return "needs a password";
  }
}

const REASONS = {
  empty: "is empty (0 bytes)",
  notPdf: "isn't a PDF file",
  damaged: "is damaged and can't be opened",
  noPages: "has no pages",
} as const;

/** Reads and validates a PDF. Encrypted files with only an owner password are unlocked silently. */
export async function openPdf(path: string, password?: string): Promise<OpenResult> {
  let bytes: Uint8Array;
  try {
    bytes = password === undefined ? await readPdf(path) : await decryptPdf(path, password);
  } catch (e) {
    if (isOpenError(e) && e.kind === "invalidPassword") return { status: "wrongPassword" };
    return { status: "error", reason: describeError(e) };
  }
  const result = await inspectPdf(bytes);
  if (result.ok) return { status: "ok", bytes, doc: result.doc };
  if (result.kind !== "encrypted") return { status: "error", reason: REASONS[result.kind] };
  if (password !== undefined) return { status: "error", reason: REASONS.damaged };
  // Try an empty password: files restricted only by an owner password open this way.
  const unlocked = await openPdf(path, "");
  return unlocked.status === "wrongPassword" ? { status: "locked" } : unlocked;
}

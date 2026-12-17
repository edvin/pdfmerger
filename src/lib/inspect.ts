import { PDFDocument } from "pdf-lib";

export type Inspection =
  | { ok: true; pageCount: number; doc: PDFDocument }
  | { ok: false; kind: "empty" | "notPdf" | "encrypted" | "damaged" | "noPages"; detail?: string };

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

/** Readers accept the header anywhere in the first 1024 bytes. */
function hasPdfHeader(bytes: Uint8Array): boolean {
  const end = Math.min(bytes.length, 1024) - PDF_MAGIC.length;
  outer: for (let i = 0; i <= end; i++) {
    for (let j = 0; j < PDF_MAGIC.length; j++) if (bytes[i + j] !== PDF_MAGIC[j]) continue outer;
    return true;
  }
  return false;
}

/** Decides whether pdf-lib (the export side) can use these bytes, and if not, why. */
export async function inspectPdf(bytes: Uint8Array): Promise<Inspection> {
  if (bytes.length === 0) return { ok: false, kind: "empty" };
  if (!hasPdfHeader(bytes)) return { ok: false, kind: "notPdf" };
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    // pdf-lib's EncryptedPDFError has the generic name "Error", so match on the message.
    if (/is encrypted/i.test(message)) return { ok: false, kind: "encrypted" };
    return { ok: false, kind: "damaged", detail: message };
  }
  const pageCount = doc.getPageCount();
  return pageCount ? { ok: true, pageCount, doc } : { ok: false, kind: "noPages" };
}

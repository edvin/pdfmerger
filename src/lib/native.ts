import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open, save } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";

export async function readPdf(path: string): Promise<Uint8Array> {
  return new Uint8Array(await invoke<ArrayBuffer>("read_pdf", { path }));
}

/** Mirrors `OpenError` in src-tauri/src/pdf.rs. */
export type OpenError =
  | { kind: "notFound" | "permissionDenied" | "invalidPassword" }
  | { kind: "io" | "damaged"; message: string };

export async function decryptPdf(path: string, password: string): Promise<Uint8Array> {
  return new Uint8Array(await invoke<ArrayBuffer>("decrypt_pdf", { path, password }));
}

export async function writePdf(path: string, bytes: Uint8Array): Promise<void> {
  await invoke("write_pdf", bytes, { headers: { "x-path": encodeURIComponent(path) } });
}

export async function pickPdfs(): Promise<string[]> {
  const result = await open({ multiple: true, filters: [{ name: "PDF", extensions: ["pdf"] }] });
  return result ?? [];
}

export async function pickSavePath(defaultName = "merged.pdf"): Promise<string | null> {
  return save({ defaultPath: defaultName, filters: [{ name: "PDF", extensions: ["pdf"] }] });
}

export const reveal = (path: string) => revealItemInDir(path);

export const isMac = navigator.userAgent.includes("Mac");

export type DropState = "idle" | "over";

/** Listens for files dragged onto the window from Finder / Explorer. */
export function onFileDrop(onState: (s: DropState) => void, onDrop: (paths: string[]) => void) {
  return getCurrentWebview().onDragDropEvent((event) => {
    const p = event.payload;
    if (p.type === "enter" || p.type === "over") onState("over");
    else if (p.type === "leave") onState("idle");
    else if (p.type === "drop") {
      onState("idle");
      onDrop(p.paths);
    }
  });
}

export const basename = (path: string) => path.split(/[\\/]/).pop() ?? path;

export const startupFiles = () => invoke<string[]>("startup_files");

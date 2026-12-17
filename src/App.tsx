import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { initialState, keptPages, reducer } from "./lib/model";
import { loadPdf, mergePages, unloadPdf } from "./lib/pdf";
import { basename, isMac, startupFiles, onFileDrop, pickPdfs, pickSavePath, reveal, writePdf } from "./lib/native";
import { openPdf, type OpenResult } from "./lib/open";
import type { PDFDocument } from "pdf-lib";
import { IssueList, type Issue } from "./components/IssueList";
import { PasswordSheet } from "./components/PasswordSheet";
import { PageGrid } from "./components/PageGrid";
import { SourceList } from "./components/SourceList";
import "./App.css";

type Toast = { kind: "saved"; path: string; pages: number; bytes: number } | { kind: "error"; message: string };

let nextColor = 0;

export default function App() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [dropping, setDropping] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [thumbWidth, setThumbWidth] = useState(() => Number(localStorage.getItem("thumbWidth")) || 130);
  useEffect(() => localStorage.setItem("thumbWidth", String(thumbWidth)), [thumbWidth]);
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = (t: Toast) => {
    setToast(t);
    window.clearTimeout(toastTimer.current);
    if (t.kind === "saved") toastTimer.current = window.setTimeout(() => setToast(null), 6000);
  };

  const [issues, setIssues] = useState<Issue[]>([]);
  const [locked, setLocked] = useState<string[]>([]);
  const addIssues = (more: Issue[]) => more.length && setIssues((prev) => [...prev, ...more]);

  /** Registers a successfully opened file; a renderer failure still counts as a damaged file. */
  const addDoc = useCallback(async (path: string, bytes: Uint8Array, doc: PDFDocument): Promise<Issue | null> => {
    const id = crypto.randomUUID();
    try {
      const pageCount = await loadPdf(id, bytes, doc);
      dispatch({ type: "add", doc: { id, name: basename(path), path, pageCount, color: nextColor++ } });
      return null;
    } catch (e) {
      console.error(`Failed to render ${path}`, e);
      unloadPdf(id);
      return { name: basename(path), reason: "is damaged and can't be opened" };
    }
  }, []);

  const addFiles = useCallback(
    async (paths: string[]) => {
      const found: Issue[] = [];
      const needPassword: string[] = [];
      for (const path of paths) {
        const name = basename(path);
        if (!name.toLowerCase().endsWith(".pdf")) {
          found.push({ name, reason: "isn't a PDF file" });
          continue;
        }
        setBusy(`Opening ${name}…`);
        const result: OpenResult = await openPdf(path);
        if (result.status === "ok") {
          const issue = await addDoc(path, result.bytes, result.doc);
          if (issue) found.push(issue);
        } else if (result.status === "locked") needPassword.push(path);
        else if (result.status === "error") found.push({ name, reason: result.reason });
      }
      setBusy(null);
      addIssues(found);
      if (needPassword.length) setLocked((prev) => [...prev, ...needPassword]);
    },
    [addDoc],
  );

  /** Resolves false for a wrong password so the sheet can ask again. */
  const unlock = async (password: string): Promise<boolean> => {
    const path = locked[0];
    const result = await openPdf(path, password);
    if (result.status === "wrongPassword") return false;
    if (result.status === "ok") {
      const issue = await addDoc(path, result.bytes, result.doc);
      if (issue) addIssues([issue]);
    } else if (result.status === "error") addIssues([{ name: basename(path), reason: result.reason }]);
    setLocked((prev) => prev.slice(1));
    return true;
  };

  useEffect(() => {
    const unlisten = onFileDrop((s) => setDropping(s === "over"), addFiles);
    return () => {
      unlisten.then((f) => f());
    };
  }, [addFiles]);

  const startupLoaded = useRef(false);
  useEffect(() => {
    if (startupLoaded.current) return;
    startupLoaded.current = true;
    startupFiles().then((paths) => {
      if (paths.length) addFiles(paths);
    });
  }, [addFiles]);

  const browse = async () => addFiles(await pickPdfs());

  const removeDoc = (id: string) => {
    dispatch({ type: "removeDoc", docId: id });
    unloadPdf(id);
  };

  const kept = keptPages(state);

  const exportPdf = async () => {
    if (!kept.length) return;
    const path = await pickSavePath();
    if (!path) return;
    setBusy("Merging…");
    try {
      const bytes = await mergePages(kept);
      await writePdf(path, bytes);
      showToast({ kind: "saved", path, pages: kept.length, bytes: bytes.length });
    } catch (e) {
      showToast({ kind: "error", message: `Could not save: ${e instanceof Error ? e.message : e}` });
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "o") {
        e.preventDefault();
        browse();
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        exportPdf();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const empty = state.sources.length === 0;
  const removedCount = state.pages.length - kept.length;

  return (
    <div className="app" data-platform={isMac ? "mac" : "win"} data-dropping={dropping || undefined}>
      {empty ? (
        <main className="empty">
          <div className="titlebar-drag" data-tauri-drag-region />
          <div className="dropzone">
            <div className="dropzone-art" aria-hidden>
              <span />
              <span />
              <span />
            </div>
            <h1>Drop PDFs here</h1>
            <p>or</p>
            <button className="btn primary" onClick={browse}>
              Choose files…
            </button>
            <p className="fineprint">Files are merged on this computer and never uploaded.</p>
          </div>
        </main>
      ) : (
        <>
          <aside className="sidebar">
            <div className="titlebar-spacer" data-tauri-drag-region />
            <div className="sidebar-head">Documents</div>
            <SourceList sources={state.sources} dispatch={dispatch} onRemove={removeDoc} />
            {state.sources.length > 1 && <p className="sidebar-hint">Drag to change document order</p>}
            <div className="sidebar-foot">
              <button className="btn wide" onClick={browse}>
                <span aria-hidden>+</span> Add PDFs…
              </button>
              <button
                className="btn ghost"
                onClick={() => {
                  state.sources.forEach((s) => unloadPdf(s.id));
                  dispatch({ type: "clear" });
                }}
              >
                Clear
              </button>
            </div>
          </aside>
          <section className="workspace">
            <header className="toolbar" data-tauri-drag-region>
              <h1 data-tauri-drag-region>Merge PDFs</h1>
              <span className="muted" data-tauri-drag-region>
                {state.sources.length} {state.sources.length === 1 ? "file" : "files"} · {kept.length} {kept.length === 1 ? "page" : "pages"}
              </span>
              <button className="btn primary" disabled={!kept.length || !!busy} onClick={exportPdf}>
                Merge &amp; Save…
              </button>
            </header>
            <div className="grid-scroll">
              <div className="grid-head">
                <h2>Combined document</h2>
                {removedCount > 0 && (
                  <span className="muted">
                    {removedCount} {removedCount === 1 ? "page" : "pages"} will be left out
                  </span>
                )}
                <input
                  className="zoom"
                  type="range"
                  min={90}
                  max={240}
                  step={10}
                  value={thumbWidth}
                  onChange={(e) => setThumbWidth(Number(e.target.value))}
                  aria-label="Thumbnail size"
                />
              </div>
              <PageGrid pages={state.pages} sources={state.sources} dispatch={dispatch} thumbWidth={thumbWidth} />
            </div>
            <div className="grid-fade" aria-hidden />
          </section>
        </>
      )}

      {dropping && <div className="drop-overlay">Drop to add PDFs</div>}
      {busy && <div className="busy">{busy}</div>}
      {issues.length > 0 && <IssueList issues={issues} onDismiss={() => setIssues([])} />}
      {locked.length > 0 && (
        <PasswordSheet name={basename(locked[0])} remaining={locked.length - 1} onUnlock={unlock} onSkip={() => setLocked((prev) => prev.slice(1))} />
      )}
      {toast && (
        <div className="toast" data-kind={toast.kind} role="status">
          {toast.kind === "saved" ? (
            <>
              <span className="toast-icon">✓</span>
              <div>
                <strong>Saved {basename(toast.path)}</strong>
                <span className="muted">
                  {toast.pages} pages · {(toast.bytes / 1024 / 1024).toFixed(1)} MB
                </span>
              </div>
              <button className="btn" onClick={() => reveal(toast.path)}>
                Reveal in {isMac ? "Finder" : "Explorer"}
              </button>
            </>
          ) : (
            <span>{toast.message}</span>
          )}
          <button className="icon-btn" title="Dismiss" onClick={() => setToast(null)}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}

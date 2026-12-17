import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { initialState, keptPages, reducer } from "./lib/model";
import { EncryptedPdfError, loadPdf, mergePages, unloadPdf } from "./lib/pdf";
import { basename, isMac, startupFiles, onFileDrop, pickPdfs, pickSavePath, readPdf, reveal, writePdf } from "./lib/native";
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

  const showToast = useCallback((t: Toast) => {
    setToast(t);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), t.kind === "error" ? 8000 : 6000);
  }, []);

  const addFiles = useCallback(
    async (paths: string[]) => {
      const failures: string[] = [];
      for (const path of paths) {
        const name = basename(path);
        setBusy(`Opening ${name}…`);
        try {
          const id = crypto.randomUUID();
          const pageCount = await loadPdf(id, await readPdf(path));
          dispatch({ type: "add", doc: { id, name, path, pageCount, color: nextColor++ } });
        } catch (e) {
          console.error(`Failed to open ${path}`, e);
          failures.push(e instanceof EncryptedPdfError ? `${name} is password-protected` : `${name} could not be opened`);
        }
      }
      setBusy(null);
      if (failures.length) showToast({ kind: "error", message: failures.join(" · ") });
    },
    [showToast],
  );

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

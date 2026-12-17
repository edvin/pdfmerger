import React from "react";
import ReactDOM from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import App from "./App";

if (import.meta.env.DEV) {
  const fwd = (...args: unknown[]) =>
    invoke("dev_log", { message: args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}\n${a.stack}` : typeof a === "string" ? a : JSON.stringify(a))).join(" ") }).catch(() => {});
  const orig = console.error;
  console.error = (...a) => (orig(...a), fwd(...a));
  const origWarn = console.warn;
  console.warn = (...a) => (origWarn(...a), fwd("warn:", ...a));
  window.addEventListener("error", (e) => fwd("uncaught:", e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => fwd("unhandled rejection:", e.reason));
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

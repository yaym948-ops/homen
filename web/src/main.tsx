import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import "./index.css";
import { SessionProvider } from "./lib/session";

// Installable app: lets the phone share ads from عقار / حراج straight into homeN (share target).
if ("serviceWorker" in navigator && import.meta.env.PROD) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); (window as unknown as { installPrompt?: Event }).installPrompt = e; });

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {/* Page changes run as transitions: the current page stays on screen until the next one is ready. */}
    <BrowserRouter future={{ v7_startTransition: true }}>
      <SessionProvider>
        <App />
      </SessionProvider>
    </BrowserRouter>
  </React.StrictMode>,
);

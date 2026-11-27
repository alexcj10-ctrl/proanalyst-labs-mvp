import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import { PreferenceTransferSource } from "./components/PreferenceTransfer.jsx";
import { isTransferSourceLocation } from "./preferences-transfer.js";

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("Elemento #root non trovato in index.html");
}

createRoot(rootEl).render(
  <StrictMode>
    {isTransferSourceLocation(window.location) ? <PreferenceTransferSource /> : <App />}
  </StrictMode>
);

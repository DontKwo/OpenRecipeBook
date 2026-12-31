import React from "react";
import ReactDOM from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import { App } from "./app/App";
import { isBrowserDemoMode } from "./domain/storage/recipeStorageService";
import { applyThemeAndAccent } from "./styles/themeManager";
import "./styles/theme.css";

applyThemeAndAccent();
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (): void => applyThemeAndAccent());
if (isBrowserDemoMode()) {
  registerSW({ immediate: true });
}

const rootElement = document.getElementById("root");
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

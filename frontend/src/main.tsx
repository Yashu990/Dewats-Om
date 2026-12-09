import "@fontsource/playfair-display/700.css";
import "@fontsource/source-sans-3/400.css";
import "@fontsource/source-sans-3/600.css";
import "@fontsource/fira-code/400.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./i18n";
import "./demo/registry";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import { App } from "./app/App";
import { SessionProvider } from "./features/auth/session";
import { DemoProvider } from "./demo/store";

// Service worker: precaches the app shell, fonts and reference pictures so they open offline.
registerSW({ immediate: true });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SessionProvider>
      <DemoProvider>
        <App />
      </DemoProvider>
    </SessionProvider>
  </StrictMode>,
);

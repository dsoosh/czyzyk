import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App";
import { AuthProvider } from "./auth/AuthProvider";
import { listenForInstallOffer } from "./lib/install";
import { getSupabase } from "./lib/supabase";
import "./index.css";

listenForInstallOffer();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider client={getSupabase()}>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);

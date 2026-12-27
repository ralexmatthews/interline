import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { startNet } from "./app/useGame.ts";
import { App } from "./ui/App.tsx";
import "./ui/app.css";

startNet();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

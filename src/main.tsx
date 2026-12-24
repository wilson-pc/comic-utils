import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "antd/dist/reset.css";
import { RouterProvider } from "react-router";
import { router } from "./router.tsx";
import "./pages/pages.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
    <footer className="app-footer">
      <span>Código fuente: </span>
      <a
        href="https://github.com/wilson-pc/comic-utils"
        target="_blank"
        rel="noopener noreferrer"
      >
        GitHub
      </a>
    </footer>
  </StrictMode>,
);

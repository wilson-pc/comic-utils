import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  define: {
    __dirname: '"/"',
    global: "window",
  },
  resolve: {
    alias: {
      path: "path-browserify",
    },
  },
  plugins: [react()],
  optimizeDeps: {
    exclude: ["@jsquash/jpeg"],
  },
});

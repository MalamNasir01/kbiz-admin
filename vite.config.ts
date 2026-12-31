import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  css: {
    modules: {
      localsConvention: "camelCaseOnly",
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Keep the offline POS bundle strictly code-split from the rest of the admin
        manualChunks(id) {
          if (id.includes("/src/pos/")) {
            return "pos";
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5174,
    proxy: {
      "/api": {
        target: process.env.API_INTERNAL_URL || "http://localhost:8000",
        changeOrigin: true,
      },
    },
  },
});

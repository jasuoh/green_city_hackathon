import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    // Same origin in dev and production: the backend serves /api/*, so no CORS setup.
    proxy: {
      "/api": `http://localhost:${process.env.API_PORT ?? 8000}`,
    },
  },
});

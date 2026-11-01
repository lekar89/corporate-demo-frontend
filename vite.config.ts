import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "CORPORATE_DEMO_");
  const backend = env.CORPORATE_DEMO_BACKEND_URL || "http://127.0.0.1:8001";

  return {
    plugins: [react()],
    server: { proxy: { "/api": backend } },
    preview: { proxy: { "/api": backend } },
  };
});

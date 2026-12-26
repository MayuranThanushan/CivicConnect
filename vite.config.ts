/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { localBackendPlugin } from "./dev/local-backend.ts";

export default defineConfig(({ mode, command }) => {
  const remote = loadEnv(mode, ".", "VITE_").VITE_SUPABASE_URL;
  // With no Supabase address, "npm run dev" uses the free local database.
  const local = command === "serve" && !remote && mode !== "test";
  return {
    plugins: [react(), ...(local ? [localBackendPlugin(".local-db")] : [])],
    server: { watch: { ignored: ["**/.local-db/**"] } },
    test: { include: ["tests/**/*.test.ts"] },
  };
});

/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { localBackendPlugin } from "./dev/local-backend.ts";

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, ".", "VITE_"), remote = env.VITE_SUPABASE_URL;
  if (remote && command === "build" && !(env.VITE_SUPABASE_KEY && env.VITE_CONTACT_EMAIL)) throw new Error("Set VITE_SUPABASE_KEY and VITE_CONTACT_EMAIL too. See docs/DEPLOY.md.");
  // With no Supabase address, "npm run dev" uses the free local database.
  const local = command === "serve" && !remote && mode !== "test";
  return {
    plugins: [react(), ...(local ? [localBackendPlugin(".local-data")] : [])],
    server: { watch: { ignored: ["**/.local-data/**"] } },
    test: { include: ["tests/**/*.test.ts"] },
  };
});

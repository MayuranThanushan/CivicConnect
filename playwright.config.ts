import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e", fullyParallel: true, workers: 4, timeout: 30_000, expect: { timeout: 7_000 }, reporter: "line",
  use: { baseURL: "http://localhost:5199", channel: "msedge", viewport: { width: 390, height: 844 }, locale: "en-GB", trace: "retain-on-failure", serviceWorkers: "block" },
  projects: [{ name: "journeys", testIgnore: "storm.spec.ts" }, { name: "storm", testMatch: "storm.spec.ts", dependencies: ["journeys"] }],
  webServer: { command: "npx vite build --mode e2e --outDir dist-e2e --logLevel warn && npx vite preview --mode e2e --outDir dist-e2e --port 5199 --strictPort", url: "http://localhost:5199", env: { VITE_SUPABASE_URL: "", VITE_SUPABASE_KEY: "", VITE_CONTACT_EMAIL: "contact@example.test" }, timeout: 30_000 },
});

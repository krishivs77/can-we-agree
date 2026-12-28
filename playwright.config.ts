import { defineConfig, devices } from "@playwright/test";

/** Runs against the built files, served with the real security headers. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: "http://localhost:4318", trace: "retain-on-failure" },
  webServer: { command: "npx vite preview --port 4318 --strictPort", port: 4318 },
  projects: [
    { name: "chromium", use: { ...devices["Pixel 7"] } },
    { name: "webkit", use: { ...devices["iPhone 13"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
  ],
});

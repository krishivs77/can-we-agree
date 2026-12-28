import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import vercel from "./vercel.json" with { type: "json" };

const headers = Object.fromEntries(vercel.headers[0]?.headers.map(({ key, value }) => [key, value]) ?? []);

export default defineConfig({
  plugins: [react()],
  // The security policy blocks data: addresses, so every asset stays a file.
  build: { assetsInlineLimit: 0 },
  // The local preview sends the headers Vercel will, so tests catch policy mistakes.
  preview: { headers },
  test: { include: ["src/**/*.test.ts"] },
});

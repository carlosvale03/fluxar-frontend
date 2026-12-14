import path from "node:path"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Mesmo alias do tsconfig.json: "@/*" aponta para "./src/*"
    alias: {
      "@": path.resolve(__dirname, "src"),
      "framer-motion": path.resolve(__dirname, "tests/mocks/framer-motion.tsx"),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
  },
})

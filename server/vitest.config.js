import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["tests/setup.js"],
    // Test files share one in-memory database
    fileParallelism: false,
    // The first run downloads a MongoDB binary
    hookTimeout: 120000,
  },
});

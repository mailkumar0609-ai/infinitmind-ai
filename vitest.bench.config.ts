import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Only for `npm run bench` (calls paid models). Kept apart so `npm test` never runs it.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["src/**/*.bench.ts"] },
});

import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // With RIDESHARE_LOCAL_POSTGRES=1 every file shares one isolated database, so files run one at a time.
  test: { include: ["tests/**/*.test.ts"], fileParallelism: process.env.RIDESHARE_LOCAL_POSTGRES !== "1" },
});

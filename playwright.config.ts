import { defineConfig, devices } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataFile = join(tmpdir(), `coco-e2e-${randomUUID()}.json`);
process.env.COCO_E2E_DATA_FILE = dataFile;
export default defineConfig({
  testDir: "./tests/e2e",
  globalTeardown: "./tests/e2e/teardown.ts",
  fullyParallel: false,
  workers: 1,
  use: { baseURL: "http://127.0.0.1:5173", ...devices["Desktop Chrome"] },
  webServer: [
    {
      command: "npm run dev -w @coco/api",
      url: "http://127.0.0.1:3000/health/ready",
      reuseExistingServer: false,
      env: { PARENT_PIN: "123456", LOCAL_DATA_FILE: dataFile, NODE_ENV: "development", PORT: "3000" },
      timeout: 30000,
    },
    { command: "npm run dev -w @coco/web -- --host 127.0.0.1", url: "http://127.0.0.1:5173", reuseExistingServer: false, timeout: 30000 },
  ],
});

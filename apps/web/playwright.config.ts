import { defineConfig, devices } from "@playwright/test";

const python = process.platform === "win32" ? ".venv\\Scripts\\python" : "python";

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  workers: 1,
  // Dùng Chrome đã cài sẵn, không tải thêm trình duyệt
  use: { ...devices["Desktop Chrome"], channel: "chrome", baseURL: "http://localhost:3100" },
  webServer: [
    {
      command: `${python} scripts/e2e_server.py`,
      cwd: "../api",
      url: "http://127.0.0.1:8100/api/health",
      timeout: 120_000,
    },
    {
      command: "npm run build && npm run start -- -p 3100 -H 127.0.0.1",
      env: { API_URL: "http://127.0.0.1:8100" },
      url: "http://localhost:3100/login",
      timeout: 240_000,
    },
  ],
});

import { defineConfig } from "@playwright/test";

const origin = "http://127.0.0.1:4173";
const repoPath = "/pretty-md/";

export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: origin + repoPath,
    browserName: "chromium",
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort --base ${repoPath}`,
    url: origin + repoPath,
  },
});

import { defineConfig, devices } from "@playwright/test";

// documentForge's interface tests, against its browser preview over the real disk code. As in storyForge: WebKit, or Chromium with SF_BROWSER=chromium.
const chromium = process.env.SF_BROWSER === "chromium";

export default defineConfig({
	testDir: "../test/documentforge-ui",
	testMatch: "**/*.ui.ts",
	outputDir: "../test-results/documentforge",
	fullyParallel: false,
	workers: 1, // the preview holds one folder at a time
	reporter: [["list"]],
	use: { baseURL: "http://127.0.0.1:1431", ...(chromium ? devices["Desktop Chrome"] : devices["Desktop Safari"]), viewport: { width: 1280, height: 800 }, trace: "retain-on-failure", screenshot: "only-on-failure" },
	projects: [{ name: chromium ? "chromium" : "webkit" }],
	webServer: { command: "npm run df:preview", cwd: "..", url: "http://127.0.0.1:1431/index.html", reuseExistingServer: true, timeout: 120_000 },
});

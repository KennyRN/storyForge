import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { documentForgePreview } from "../scripts/preview/documentforge";

const here = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

// The browser preview: development only, 127.0.0.1 only, never part of a release build.
export default defineConfig({
	root: here("src/preview"),
	clearScreen: false,
	server: { host: "127.0.0.1", port: 1431, strictPort: true, fs: { allow: [here("..")] } },
	plugins: [documentForgePreview()],
});

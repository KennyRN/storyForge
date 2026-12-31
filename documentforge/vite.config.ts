import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const here = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

// documentForge's window: src/ui (plain TypeScript and DOM). The browser preview has its own config.
export default defineConfig({
	root: here("src/ui"),
	base: "./",
	clearScreen: false,
	server: { port: 1430, strictPort: true, fs: { allow: [here("..")] } },
	build: { outDir: here("dist"), emptyOutDir: true, target: "safari15" },
});

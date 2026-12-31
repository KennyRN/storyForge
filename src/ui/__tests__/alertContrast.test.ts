import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The five alerts' contrast on Forge: Temper (Brief 20, decision 157), WCAG 2 on flat sRGB: `--ef-fg` on each tint (Temper's own: 5.1:1 or better, its table) and the
 * alert's edge colour on its tint (4.7:1 or better). IMPORTANT is Temper's own important teal.
 */
const palette = readFileSync("src/ui/theme/forge-temper.css", "utf8");
const raw = (name: string): string => new RegExp(`--${name}:\\s*([^;]+);`).exec(palette)![1].trim();
const hex = (name: string): string => {
	const v = raw(name).replace(/\/\*.*?\*\//g, "").trim();
	const ref = /^var\(--([\w-]+)\)$/.exec(v);
	if (ref) return hex(ref[1]);
	const mix = /^color-mix\(in oklab, var\(--([\w-]+)\) (\d+)%, var\(--([\w-]+)\)\)/.exec(v);
	if (mix) {
		const [a, b] = [hex(mix[1]), hex(mix[3])];
		const k = Number(mix[2]) / 100;
		return "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * k + parseInt(b.slice(i, i + 2), 16) * (1 - k)).toString(16).padStart(2, "0")).join("");
	}
	return v;
};
const lum = (h: string): number => {
	const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
	return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a: string, b: string): number => {
	const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
};
const ALERTS = [
	{ kind: "note", tint: "ef-bg-blue", edge: "ef-info" },
	{ kind: "tip", tint: "ef-bg-green", edge: "ef-green" },
	{ kind: "important", tint: "ef-bg-purple", edge: "ef-important" },
	{ kind: "warning", tint: "ef-bg-yellow", edge: "ef-warning" },
	{ kind: "caution", tint: "ef-bg-red", edge: "ef-red" },
];

describe("the five alerts' contrast on Forge: Temper", () => {
	for (const a of ALERTS) {
		it(`${a.kind}: the text and the edge are readable on the tint`, () => {
			expect(ratio(hex("ef-fg"), hex(a.tint))).toBeGreaterThanOrEqual(4.5);
			expect(ratio(hex(a.edge), hex(a.tint))).toBeGreaterThanOrEqual(3);
		});
	}
});

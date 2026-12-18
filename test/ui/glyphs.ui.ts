import { test } from "@playwright/test";
import { openPreview, shot } from "./helpers";
import { FONT_FAMILIES, FAMILY_INFO } from "../../src/core/fontFamilies";

// Decision 192: how each engine draws the arrows, ≠ and the CJK brackets in each bundled font, upright and italic, beside prose at the writing size
// (20 px). Where a bundled font lacks a glyph the system's own fallback draws it; this only makes the picture (SHOTS=1), it asserts nothing.
test("the arrows, not-equal and the brackets in every bundled font (a picture)", async ({ page }) => {
	await openPreview(page);
	await page.evaluate(
		({ families, css }) => {
			const box = document.createElement("div");
			box.id = "glyph-sheet";
			box.style.cssText = "position:fixed;inset:0;overflow:auto;background:#333c43;color:#d3c6aa;padding:16px;z-index:99999;font-size:20px;line-height:1.5";
			for (const f of families) {
				for (const italic of [false, true]) {
					const row = document.createElement("div");
					row.style.cssText = `font-family:${css[f]};font-style:${italic ? "italic" : "normal"};white-space:nowrap`;
					row.textContent = `${f}${italic ? " italic" : ""}: Sire, save in your presence → ← ↑ ↓ ≠ 【 】 ⟦ ⟧ 〔 〕`;
					box.append(row);
				}
			}
			document.body.append(box);
		},
		{ families: [...FONT_FAMILIES], css: Object.fromEntries(FONT_FAMILIES.map((f) => [f, FAMILY_INFO[f].css])) },
	);
	await page.waitForTimeout(600);
	await shot(page, "glyph-fallback");
});

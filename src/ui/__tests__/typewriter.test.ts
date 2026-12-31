import { describe, expect, it } from "vitest";
import { glideStart, heldScroll } from "../../../shared/editor/typewriter";

describe("typewriter scrolling: where the box scrolls to", () => {
	it("holds the caret's line at the middle, or a third of the way down", () => {
		expect(heldScroll(1000, 600, 1 / 2, 5000)).toBe(700);
		expect(heldScroll(1000, 600, 1 / 3, 5000)).toBe(800);
	});
	it("does nothing above the set height: the chapter's top stays at rest", () => {
		expect(heldScroll(60, 600, 1 / 2, 5000)).toBe(0);
		expect(heldScroll(300, 600, 1 / 2, 5000)).toBe(0);
		expect(heldScroll(301, 600, 1 / 2, 5000)).toBe(1);
	});
	it("never goes past the end, and a short chapter never moves", () => {
		expect(heldScroll(5000, 600, 1 / 2, 4500)).toBe(4500);
		expect(heldScroll(200, 600, 1 / 2, 0)).toBe(0);
	});
	it("a glide starts where the box is, unless the caret's line would be off screen", () => {
		expect(glideStart(700, 1000, 32, 600)).toBe(700);
		expect(glideStart(0, 1000, 32, 600)).toBe(416); // the line is just inside the bottom
		expect(glideStart(3000, 1000, 32, 600)).toBe(984); // and just inside the top
	});
});

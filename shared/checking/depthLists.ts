/**
 * Depth Check's word lists (docs/depth-check.md). Plain Markdown, a heading for each list and a bullet for each kind within it, so that one day an
 * author's own file can take their place: `parseDepthLists` reads any text in this shape, and a new heading under Senses is a new sense.
 *
 * Words are in their base form, British spelling; the check looks for their other forms itself. `…` in a phrase stands for up to three words. A hint
 * in brackets says how the word must be used: "(noun)" or "(verb)".
 */
export const DEPTH_LISTS = `
# Senses

## Sight
- **Colour:** red, crimson, scarlet, blue, green, yellow, gold, golden, silver, grey, black, white, brown, pale, dark, bright, vivid, faded
- **Light and shadow:** light (noun), glow, gleam, glint, glitter, shimmer, shine, flicker, glare, dazzle, shadow, gloom, dim, dusk, murk, silhouette
- **Movement:** flutter, sway, drift, dart, ripple, twitch, flash, blur, swirl
- **Shape and scale:** tall, squat, narrow, broad, crooked, curved, jagged, towering, slender, vast, cramped

## Sound
- **Volume:** loud, quiet, faint, deafening, muffled, hushed, roar, boom, thunder, murmur, whisper
- **Quality:** shrill, hoarse, rasp, creak, groan, hiss, rustle, clatter, clang, ring (verb), hum, buzz, thud, crack, snap, squeal, whine, sound (noun)
- **Voice:** shout, yell, mutter, growl, drawl, stammer, sob, sigh
- **Silence:** silence, silent, hush, stillness, soundless

## Touch
- **Texture:** rough, smooth, coarse, slick, sticky, gritty, silky, prickly, greasy, splintered
- **Pressure and contact:** press, squeeze, grip, brush (verb), stroke, prod, tight, loose
- **Moisture:** wet, damp, dry, clammy, soaked, slimy, sodden, moist

## Smell
- **General:** smell, scent, odour, stink, stench, reek, aroma, whiff, fragrance, perfume, musty, acrid, rancid, fetid, pungent, smoky

## Taste
- **General:** taste, flavour, sweet, sour, bitter, salty, savoury, tangy, spicy, bland, tart, metallic, creamy

## Heat and cold
- **Heat:** hot, warm, heat, scorching, sweltering, lukewarm, sweat
- **Cold:** cold, cool, chill, icy, freezing, frost, shiver

## Pain
- **Pain:** pain, ache, sting, throb, burn, sore, stab, cramp, sear, tender, raw, wince

## Posture and effort
- **Posture and effort:** crouch, stoop, hunch, stretch, lean, slump, stiff, heavy, strain, clench, tense, brace

## Balance
- **Balance:** balance, dizzy, stagger, stumble, lurch, tilt, reel, spin, topple, vertigo, giddy

## Inside the body
- **Hunger and thirst:** hungry, hunger, thirst, thirsty, parched, famished
- **Heart and breath:** heartbeat, pulse, pound, gasp, pant, breathless
- **Fatigue and nausea:** exhausted, weary, drowsy, nausea, queasy, churn

## Time felt
- **Time felt:** time dragged, time crawled, seemed like hours, an age, an eternity, in an instant, moments stretched, time slowed, no time at all

# Filter words
- **Filter words:** see, look (verb), watch (verb), notice (verb), observe, hear, listen, feel, sense (verb), could see, could hear, could feel, could smell

# Opinion
- **Judgement:** ugly, lovely, cheap, gaudy, shabby, grand, decent, filthy, pathetic, ridiculous, perfect, awful, wonderful, pretentious, smug, tacky, elegant, dreary, cosy, grim, pointless, proper
- **Degree and stance:** too, far too, barely, hardly, at least, of course, no doubt, surely, obviously, apparently, supposedly, somehow, naturally, typical, merely, only just, not even
- **Comparison:** like a, like an, as if, as though, reminded … of, the kind of, the sort of, might have been, could have passed for
- **Reaction:** hate, loathe, like (verb), love, admire, envy, despise, dread, wish, prefer, approve, resent, pity, couldn't stand, didn't trust, had never liked
- **Expectation:** should have, ought to, would have been, supposed to, meant to, expected, for once, as usual, as always

# Generic nouns
- **Buildings and rooms:** house, barn, building, room, hall, kitchen, office, shop, inn, tavern, tower, castle, hut, cottage, church, temple, stable, cellar, shed
- **Outdoors:** street, road, path, field, forest, wood, tree, hill, river, town, village, city, garden, yard, bridge, wall, gate
- **Objects:** door, window, table, chair, bed, box, bag, cup, book, knife, sword, gun, car, cart, wagon, boat, ship
- **People and animals:** man, woman, boy, girl, child, guard, soldier, stranger, crowd, dog, horse, bird

# Still verbs
- **Still verbs:** be, seem, appear, stand, lie, sit, hang, rest, remain, stay, line, fill, cover, surround, overlook
`;

export type Hint = "noun" | "verb";
export interface DepthEntry {
	/** As it is in the list; what a find is counted under. */
	term: string;
	hint?: Hint;
}
export interface DepthKind {
	/** The list: a sense's name, or "Filter words", "Opinion", "Generic nouns", "Still verbs". */
	list: string;
	kind: string;
	entries: DepthEntry[];
}
export interface DepthLists {
	/** In the order of the text; each `list` is one sense. */
	senses: DepthKind[];
	filters: DepthKind[];
	opinion: DepthKind[];
	nouns: DepthKind[];
	still: DepthKind[];
}

const SECTIONS: Record<string, keyof DepthLists> = { senses: "senses", "filter words": "filters", opinion: "opinion", "generic nouns": "nouns", "still verbs": "still" };

/** Reads lists in the shape above. A heading or a line it doesn't know is passed over. */
export function parseDepthLists(markdown: string): DepthLists {
	const out: DepthLists = { senses: [], filters: [], opinion: [], nouns: [], still: [] };
	let section: keyof DepthLists | null = null;
	let list = "";
	for (const line of markdown.split("\n")) {
		const heading = /^(#{1,2})\s+(.+?)\s*$/.exec(line);
		if (heading) {
			if (heading[1] === "#") section = SECTIONS[heading[2].toLowerCase()] ?? null;
			list = heading[2];
			continue;
		}
		const bullet = /^-\s+(?:\*\*(.+?):?\*\*:?\s*)?(.+)$/.exec(line.trim());
		if (!section || !bullet) continue;
		const entries = bullet[2]
			.split(",")
			.map((raw): DepthEntry => {
				const hint = /\((noun|verb)\)\s*$/.exec(raw);
				return { term: raw.replace(/\(.*\)\s*$/, "").trim().toLowerCase().replace(/’/g, "'"), ...(hint ? { hint: hint[1] as Hint } : {}) };
			})
			.filter((e) => e.term !== "");
		out[section].push({ list, kind: bullet[1] ?? list, entries });
	}
	return out;
}

const IRREGULAR: Record<string, string> = {
	be: "am is are was were been being i'm he's she's it's we're they're you're",
	shine: "shone", ring: "rang rung", spin: "spun", sting: "stung", stink: "stank stunk", freeze: "froze frozen", see: "saw seen", hear: "heard", feel: "felt",
	stand: "stood", lie: "lay lain lying", sit: "sat", hang: "hung", man: "men", woman: "women", child: "children", knife: "knives", burn: "burnt", lean: "leant", sweat: "sweat",
};
const IRREGULAR_PLURAL = new Set(["man", "woman", "child", "knife"]);

/** Forms that are mostly other words. */
const OTHER_WORDS = new Set(["sweater", "pants", "cracker", "stretcher", "pounds"]);

/** The forms a base word is found in. Some will not be words at all ("reded"), which does no harm. A noun has its plural only. */
export function formsOf(base: string, noun = false): { form: string; kind: "base" | "s" | "other" }[] {
	const own = (IRREGULAR[base]?.split(" ") ?? []).map((form) => ({ form, kind: "other" as const }));
	const y = /[^aeiou]y$/.test(base);
	const s = y ? `${base.slice(0, -1)}ies` : /(?:s|x|z|ch|sh)$/.test(base) ? `${base}es` : `${base}s`;
	const out: { form: string; kind: "base" | "s" | "other" }[] = [{ form: base, kind: "base" }, ...own];
	if (!IRREGULAR_PLURAL.has(base)) out.push({ form: s, kind: "s" });
	if (noun || base === "be") return out;
	const double = /^[^aeiou]*[aeiou][bdgklmnprt]$/.test(base) && !/[wxy]$/.test(base);
	const stem = base.endsWith("e") ? base.slice(0, -1) : y ? `${base.slice(0, -1)}i` : double ? base + base.slice(-1) : base;
	for (const end of ["ed", "er", "est"]) out.push({ form: stem + end, kind: "other" });
	out.push({ form: `${y ? base : base.endsWith("e") ? base.slice(0, -1) : stem}ing`, kind: "other" });
	return out.filter((f) => !OTHER_WORDS.has(f.form));
}

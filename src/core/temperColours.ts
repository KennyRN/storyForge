/**
 * Forge: Temper's colours that the author can choose for the chapter's formatting (the Fonts page), by the names the theme gives them
 * (`ui/theme/forge-temper.css`, which holds the values; a test keeps the two lists the same). The notification colours are left out: they are for notices and
 * alerts only. Temper is the only theme for now, and can't be changed.
 */
export const TEMPER_COLOURS = [
	"text-dk00",
	"amber-an00", "amber-sh01", "amber-sh02", "amber-sh03", "amber-tn01",
	"blue-an00", "blue-sh01", "blue-sh02", "blue-sh03", "blue-sh04", "blue-sh05", "blue-tn01",
	"flash-a01", "flash-a02", "flash-b01", "flash-b02", "flash-c01", "flash-c02", "flash-d01", "flash-d02",
	"ambient-dk00", "ambient-dk01", "ambient-dk02", "ambient-dk03", "ambient-dk04", "ambient-dk05", "ambient-dk06",
	"base-dk00",
] as const;
export type TemperColour = (typeof TEMPER_COLOURS)[number];

/** The words an older build stored for the three emphasis colours, and the colour each has always drawn. Read, never rewritten. */
const OLDER_WORDS = { text: "text-dk00", yellow: "amber-tn01", aqua: "flash-b01", blue: "blue-an00", orange: "flash-a01", purple: "flash-d01" } as const satisfies Record<string, TemperColour>;
export type FormattingColour = TemperColour | keyof typeof OLDER_WORDS;

const isOlderWord = (v: string): v is keyof typeof OLDER_WORDS => Object.prototype.hasOwnProperty.call(OLDER_WORDS, v);
export const isFormattingColour = (v: unknown): v is FormattingColour => typeof v === "string" && ((TEMPER_COLOURS as readonly string[]).includes(v) || isOlderWord(v));
/** The colour a stored value draws. */
export const temperColour = (v: FormattingColour): TemperColour => (isOlderWord(v) ? OLDER_WORDS[v] : v);

/**
 * Words that sound or look alike, with a few words on what each means, so the right one can be picked out at a glance. A checker can't always tell
 * which was meant, so every use is pointed at and none is called wrong. A word marked `-` is too ordinary to point at each time ("to", "no"); it
 * is still shown beside the others of its set. British spellings and meanings. Pure data and one lookup.
 */
const SETS = `
accept: agree to, take | except: apart from
advice: what you are told (a noun) | advise: to tell (a verb)
affect: to change | effect: the result
aisle: a walkway | isle: an island | I'll: I will
allowed: let | aloud: out loud
altar: in a church | alter: to change
ascent: a climb | assent: agreement
ate: did eat | eight: 8
aural: of hearing | oral: of the mouth
bail: money for release; to scoop water | bale: a bundle
bare: naked; empty | bear: the animal; to carry
beach: the shore | beech: the tree
-been: from “be” | bean: the vegetable
beat: to hit; a rhythm | beet: the vegetable
berth: a place to sleep or moor | birth: being born
board: a plank; to go aboard | bored: weary; drilled
bough: a branch | bow: to bend; the front of a ship
brake: to slow down | break: to smash; a rest
breath: the air (a noun) | breathe: to take air in (a verb)
bridal: of a bride | bridle: on a horse
-by: near; through | buy: to pay for | bye: farewell
canvas: cloth | canvass: to ask for votes
cell: a small room | sell: to give for money
ceiling: above a room | sealing: closing up
cereal: grain | serial: in parts
chord: notes together | cord: thin rope
choose: to pick (now) | chose: picked (then)
cite: to quote | sight: seeing | site: a place
cloths: pieces of fabric | clothes: what you wear
coarse: rough | course: a route; of course
complement: to complete | compliment: praise
council: a group that governs | counsel: advice
crews: teams on ships | cruise: a voyage
currant: a dried fruit | current: a flow; now
dear: loved; costly | deer: the animal
desert: dry land; to abandon | dessert: pudding
dew: on the grass | due: owed; expected
discreet: careful | discrete: separate
draft: a first version | draught: a current of air; a drink
dual: double | duel: a fight
dying: near death | dyeing: colouring
elicit: to draw out | illicit: forbidden
ensure: make certain | insure: cover against loss
fair: just; pale; a fete | fare: the cost of a ride; to get on
faint: weak; to pass out | feint: a trick move
feat: a great deed | feet: below the ankles
find: to discover | fined: made to pay
fir: the tree | fur: an animal's coat
flair: a talent | flare: a burst of light
flea: the insect | flee: to run away
flew: did fly | flu: the illness | flue: a chimney pipe
flour: for baking | flower: a bloom
-for: meant to go to | fore: the front | four: 4
foreword: an introduction | forward: ahead
formally: in a formal way | formerly: before now
forth: onward | fourth: number 4
foul: nasty | fowl: a bird
gait: a way of walking | gate: in a fence
gorilla: the ape | guerrilla: the fighter
grate: a fireplace; to shred | great: large; very good
groan: a moan | grown: got bigger
guessed: did guess | guest: a visitor
hair: on a head | hare: the animal
hall: a big room | haul: to drag
hangar: for aircraft | hanger: for coats
heal: to get better | heel: of a foot | he'll: he will
hear: with the ears | here: in this place
heard: did hear | herd: a group of animals
heir: who inherits | air: what we breathe
hoard: a hidden store | horde: a large crowd
hoarse: with a rough voice | horse: the animal
hole: a gap | whole: all of it
holy: sacred | wholly: completely
hour: 60 minutes | our: belonging to us
idle: doing nothing | idol: something worshipped
its: belonging to it | it's: it is, it has
key: for a lock | quay: where ships tie up
knead: to work dough | need: must have
knew: did know | new: not old
knight: in armour | night: after dark
knot: in a rope | -not: as in “did not”
-know: to be sure of | -no: the opposite of yes | now: at this time
lain: did lie down (had lain) | lane: a narrow road
lead: the metal; to go first | led: went first
leak: an escape of water | leek: the vegetable
lessen: to make less | lesson: something learnt
licence: a permit (a noun) | license: to permit (a verb)
lightening: getting lighter | lightning: in a storm
loan: something lent | lone: single
loose: not tight | lose: to mislay; not to win
made: did make | maid: a servant
mail: post; armour | male: a man
main: chief | mane: a horse's hair
manner: a way | manor: a large house
mantel: over a fire | mantle: a cloak
meat: to eat | meet: to come together
medal: an award | meddle: to interfere | metal: iron, gold and so on
miner: digs for ore | minor: small; under age
moan: a low sound | mown: cut, as grass
moor: open land; to tie a boat | -more: a larger amount
morning: before noon | mourning: grieving
muscle: in the body | mussel: the shellfish
naval: of a navy | navel: the belly button
-of: belonging to | off: away from; not on
-one: 1 | won: did win
-or: a choice | oar: for rowing | ore: rock with metal in it
pail: a bucket | pale: light in colour
pain: hurting | pane: a sheet of glass
pair: two of a kind | pear: the fruit | pare: to trim
passed: went by | past: time gone by; beyond
patience: calm waiting | patients: a doctor's
pause: a short stop | paws: an animal's feet
peace: no war | piece: a part
peak: the top | peek: a quick look | pique: to annoy; to stir interest
peal: of bells | peel: to strip off; a rind
pedal: for a foot | peddle: to sell
peer: to look hard; a lord | pier: over the sea
personal: private | personnel: staff
plain: simple; flat land | plane: an aircraft; a tool
pole: a long stick | poll: a vote
poor: without money | pore: to study closely; in the skin | pour: to tip out
practice: the habit (a noun) | practise: to train (a verb)
pray: to speak to a god | prey: what is hunted
precede: to go before | proceed: to go on
principal: chief; a head | principle: a belief
prise: to lever open | prize: a reward
profit: money made | prophet: a seer
quiet: without noise | quite: fairly; completely | quit: to stop
rain: from clouds | reign: to rule | rein: on a horse
raise: to lift | rays: of light | raze: to destroy
rap: to knock | wrap: to cover
read: as a book | reed: a water plant | red: the colour
real: true | reel: to stagger; a spool
retch: to heave | wretch: an unhappy person
ring: a circle; a bell's sound | wring: to twist
road: for travelling | rode: did ride | rowed: did row
role: a part played | roll: to turn over; bread
root: of a plant | route: a way there
rye: the grain | wry: twisted; dry, as humour
sail: on a boat | sale: selling
scene: part of a play; a view | -seen: from “see”
sea: the ocean | -see: with the eyes
seam: a line of stitches | seem: to appear
serf: a bound worker | surf: breaking waves
sew: with a needle | -so: therefore; very | sow: to plant seed
shear: to cut wool | sheer: very steep; thin
shore: beside the sea | sure: certain
sleigh: a sledge | slay: to kill
soar: to fly high | sore: painful
sole: only; under a foot | soul: the spirit
-some: a few | sum: a total
-son: a male child | sun: in the sky
stair: a step | stare: to look hard
stake: a post; a risk | steak: meat
stationary: not moving | stationery: paper and pens
steal: to take; to creep | steel: the metal
storey: a floor of a building | story: a tale
straight: not bent | strait: a narrow sea
suite: a set of rooms | sweet: sugary
sword: the weapon | soared: flew high
tail: an animal's | tale: a story
taught: did teach | taut: pulled tight
team: a group | teem: to swarm; to pour
tear: to rip; from an eye | tier: a level
than: compared with | -then: next; at that time
their: belonging to them | there: in that place | they're: they are
-the: as in “the door” | thee: old word for you
threw: tossed | through: in one side and out the other | thorough: complete
throne: a monarch's seat | thrown: tossed
throes: a struggle | throws: tosses
tide: of the sea | tied: fastened
tire: to grow weary | tyre: on a wheel
-to: towards; as in “to go” | too: also; more than enough | two: 2
toe: on a foot | tow: to pull along
vain: proud; without success | vein: carries blood | vane: shows the wind
vale: a valley | veil: covers a face
waist: the middle of the body | waste: to squander; rubbish
wait: to stay | weight: how heavy
wander: to roam | wonder: to ask oneself; amazement
ware: goods | wear: to have on | where: in what place | -were: the past of “are” | we're: we are
warn: to tell of danger | worn: used; had on
wave: of the sea; to signal | waive: to give up a right
way: a route; a method | weigh: to find how heavy
weak: not strong | week: seven days
weather: rain and sun | whether: if
which: what one | witch: casts spells
whine: a complaining sound | wine: the drink
whose: belonging to whom | who's: who is, who has
wood: from trees | -would: as in “would go”
-write: with a pen | right: correct; not left | rite: a ceremony | wright: a maker
yoke: on oxen | yolk: of an egg
your: belonging to you | you're: you are | yore: long ago
`;

interface Entry {
	word: string;
	set: { word: string; meaning: string }[];
}
const ENTRIES = new Map<string, Entry>();
for (const line of SETS.trim().split("\n")) {
	const members = line.split(" | ").map((part) => {
		const [name, meaning] = part.split(/: (.*)/s);
		return { ordinary: name.startsWith("-"), word: name.replace(/^-/, ""), meaning };
	});
	const set = members.map(({ word, meaning }) => ({ word, meaning }));
	for (const m of members) if (!m.ordinary) ENTRIES.set(m.word.toLowerCase(), { word: m.word, set });
}
export const HOMOPHONE_WORDS: readonly string[] = [...ENTRIES.keys()];

/** What a word means and what it could be confused with, or null when it isn't one to point at. The word itself comes first. */
export function homophoneNote(word: string): string | null {
	const entry = ENTRIES.get(word.toLowerCase().replace(/’/g, "'"));
	if (!entry) return null;
	const say = (m: { word: string; meaning: string }): string => `${m.word.replace("'", "’")}: ${m.meaning}`;
	return [...entry.set.filter((m) => m.word === entry.word), ...entry.set.filter((m) => m.word !== entry.word)].map(say).join(" · ");
}

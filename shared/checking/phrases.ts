/**
 * Wordy phrases with a shorter way to say each, and clichés. Written for storyForge, in British English. The patterns are plain words, with
 * `(a|b)` for a choice and `?` after an optional word in brackets. A find is something to look at: a character may well talk like this. Pure data.
 */
const WORDY = `
a (large|great|vast) number of: many
a (large|great) (amount|deal) of: much, a lot of
a majority of: most
all of a sudden: suddenly
as a result of: because of
as of yet: yet
at all times: always
at that (moment|point) in time: then
at the present (time|moment): now
at this (moment|point) in time: now
at the same time as: as, while
by means of: by, with
came to a (stop|halt): stopped
came to the (conclusion|realisation|realization) that: decided, realised
despite the fact that: although
due to the fact that: because
each and every: each, every
every single: every
first and foremost: first
for the purpose of: for, to
for the reason that: because
gave a (nod|shrug|sigh|smile|laugh): nodded, shrugged, sighed, smiled, laughed
give consideration to: consider
had the ability to: could
has the ability to: can
in a (hasty|quick|slow|careful|quiet) (manner|fashion): hastily, quickly, slowly, carefully, quietly
in close proximity to: near
in excess of: more than
in order to: to
in spite of the fact that: although
in the direction of: towards
in the event that: if
in the (middle|midst) of: amid, during
in the near future: soon
in the process of: leave it out
in the vicinity of: near
it is (important|worth) (to note|noting) that: leave it out
made a (decision|choice): decided, chose
made an attempt to: tried to
made (his|her|their|its|my|our|your) way: went, walked
make a decision: decide
none at all: none
on a (daily|regular) basis: daily, regularly
on account of the fact that: because
on the grounds that: because
on the part of: by
owing to the fact that: because
prior to: before
subsequent to: after
take into consideration: consider
the fact that: that
the majority of: most
the reason why: why, the reason
there (is|was) no doubt that: no doubt
took a (look|glance) at: looked at, glanced at
took a (seat|step): sat, stepped
until such time as: until
was of the opinion that: thought
whether or not: whether
with regard to: about
with the exception of: except
absolutely essential: essential
added bonus: bonus
advance warning: warning
close proximity: near
completely (empty|full|silent|surrounded): without “completely”
end result: result
final outcome: outcome
fell down: fell
free gift: gift
joined together: joined
nodded (his|her|their|my) head: nodded
past history: history
rose up: rose
shrugged (his|her|their|my) shoulders: shrugged
unexpected surprise: surprise
`;

const CLICHES = `
(as )?black as (coal|night|pitch)
(as )?blind as a bat
(as )?bold as brass
(as )?brave as a lion
(as )?bright as a button
(as )?busy as a bee
(as )?clear as (day|crystal|mud|a bell)
(as )?cold as (ice|stone)
(as )?cool as a cucumber
(as )?dead as a (dodo|doornail)
(as )?deaf as a post
(as )?easy as pie
(as )?fit as a fiddle
(as )?flat as a pancake
(as )?free as a bird
(as )?fresh as a daisy
(as )?good as gold
(as )?hard as nails
(as )?high as a kite
(as )?light as a feather
(as )?mad as a hatter
(as )?old as the hills
(as )?pale as (a ghost|death)
(as )?pretty as a picture
(as )?quick as (a flash|lightning)
(as )?quiet as (a mouse|the grave)
(as )?red as a (beetroot|rose)
(as )?right as rain
(as )?silent as the grave
(as )?sharp as a (razor|tack)
(as )?sick as a dog
(as )?sly as a fox
(as )?smooth as silk
(as )?sober as a judge
(as )?solid as a rock
(as )?strong as an ox
(as )?stubborn as a mule
(as )?thick as thieves
(as )?thin as a rake
(as )?white as (a sheet|a ghost|snow)
a bolt from the blue
a breath of fresh air
a chill (ran|went) (up|down) (his|her|their|my) spine
a deafening silence
a diamond in the rough
a fate worse than death
a fish out of water
a matter of life and death
a needle in a haystack
a sight for sore eyes
a (single|lone) tear (ran|rolled|slid|trickled) down
a sigh of relief
a taste of (his|her|their|my) own medicine
add insult to injury
against all odds
all hell broke loose
all walks of life
armed to the teeth
at death['’]s door
at the (crack of dawn|end of the day|drop of a hat|eleventh hour)
avoid(ed|ing)? (it |him |her |them )?like the plague
back to square one
bat out of hell
bated breath
better late than never
between a rock and a hard place
bit(e|ing)? the bullet
blood (ran|run|turned) (cold|to ice)
blood(-| )curdling
bur(ied|y|ying) the hatchet
burst(ing)? into tears
butterflies in (his|her|their|my) stomach
by the skin of (his|her|their|my) teeth
calm before the storm
chilled to the bone
could (have )?cut the (air|tension|atmosphere) with a knife
crystal clear
dark and stormy night
dead as a dodo
devil may care
dropp?(ed|ing)? like flies
eyes (like|as big as|as wide as) saucers
eyes (sparkled|shone|twinkled) like (diamonds|stars)
faint of heart
few and far between
fit for a king
fought tooth and nail
frozen (in time|to the spot|with fear)
grinning from ear to ear
ground to a halt
head over heels
heart (of gold|of stone|skipped a beat|sank like a stone|in (his|her|their|my) mouth|pounded in (his|her|their|my) chest)
hook, line,? and sinker
in the blink of an eye
in the nick of time
it was all a dream
jump(ed|ing)? out of (his|her|their|my) skin
knight in shining armour
last but not least
legs (turned to|like) jelly
let sleeping dogs lie
let the cat out of the bag
like a (bull in a china shop|deer in the headlights|moth to a flame|ton of bricks|house on fire|knife through butter|rabbit in the headlights)
like (clockwork|greased lightning|two peas in a pod|there was no tomorrow)
lips curled into a smile
little did (he|she|they|i) know
living on borrowed time
love at first sight
made (his|her|their|my) blood boil
night and day
no stone unturned
off the beaten track
on cloud nine
once in a blue moon
only time (will|would) tell
out of the frying pan
over (his|her|their|my) dead body
plain as day
play(ed|ing)? with fire
raining cats and dogs
rooted to the spot
rude awakening
safe and sound
saved by the bell
scared to death
see(ing|n)? red
sent shivers (up|down) (his|her|their|my) spine
sick and tired
silence (was deafening|hung in the air)
skeletons? in the (closet|cupboard)
slept like a (log|baby)
stuck out like a sore thumb
sweat(ing|ed)? like a pig
the (elephant in the room|last straw|lesser of two evils|tip of the iceberg|calm before the storm|light at the end of the tunnel|weight of the world)
the rest is history
the writing (is|was) on the wall
thick and fast
through thick and thin
time (stood still|heals all wounds)
to no avail
trembl(ed|ing) like a leaf
turned over a new leaf
under the weather
waited with baited breath
weak at the knees
when all is said and done
white(-| )knuckled
with all (his|her|their|my) might
world came crashing down
`;

const lines = (text: string): string[] => text.trim().split("\n");
/** Whole words only, over any spaces but not a line's end, and with either apostrophe. */
const whole = (patterns: readonly string[]): RegExp => new RegExp(`(?<![\\p{L}\\p{N}])(?:${patterns.map((p) => p.replace(/\((?!\?)/g, "(?:").replace(/ /g, "[ \\t]+")).join("|")})(?![\\p{L}\\p{N}])`, "giu");
/** The longest first, so that "in spite of the fact that" is one find and not "the fact that". */
const longestFirst = (a: string, b: string): number => b.length - a.length;

const wordy = lines(WORDY)
	.map((line) => ({ pattern: line.slice(0, line.indexOf(": ")), shorter: line.slice(line.indexOf(": ") + 2) }))
	.sort((a, b) => longestFirst(a.pattern, b.pattern))
	.map((w) => ({ ...w, alone: whole([w.pattern]) }));
export const WORDY_PHRASES = whole(wordy.map((w) => w.pattern));
export const CLICHE_PHRASES = whole(lines(CLICHES).sort(longestFirst));

/** What could stand in place of a wordy phrase. */
export function shorterFor(phrase: string): string {
	const found = wordy.find((w) => phrase.match(w.alone)?.[0].length === phrase.length);
	if (!found) return "";
	return /^(?:leave|without)/.test(found.shorter) ? `Perhaps ${found.shorter}` : `Perhaps: ${found.shorter}`;
}

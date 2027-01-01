//! The verbs of a text that show a tense, and its passives, from Harper's label for each word.
//!
//! Only what the words themselves show is reported: a verb whose tense can't be told ("put", "read"), or a word more likely to be a noun
//! ("the walks"), is left out. Which tense the story is in, and what is speech, is the window's business (`shared/checking/tenses.ts`).
use harper_core::{Document, DictWordMetadata, Token, TokenKind};
use serde::Serialize;

#[derive(Serialize, Debug, Clone, Copy, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum VerbForm {
    Past,
    Present,
    Future,
}

#[derive(Serialize, Debug, Clone, Copy, PartialEq)]
pub struct Verb {
    pub from: usize,
    pub to: usize,
    pub form: VerbForm,
}

#[derive(Serialize, Debug, Clone, Copy, PartialEq)]
pub struct Passive {
    pub from: usize,
    pub to: usize,
}

const BE_PAST: &[&str] = &["was", "were", "wasn't", "weren't"];
const BE_PRESENT: &[&str] = &["am", "is", "are", "isn't", "aren't"];
const BE_OTHER: &[&str] = &["be", "been", "being"];
const GET: &[&str] = &["get", "gets", "got", "getting", "gotten"];
const HAVE: &[&str] = &["have", "has", "had", "having", "haven't", "hasn't", "hadn't"];
/// Plainly present whatever is round them.
const PRESENT: &[&str] = &["has", "hasn't", "does", "doesn't", "can't", "cannot"];
/// Present when they have a subject before them, or open a question.
const PRESENT_WITH_SUBJECT: &[&str] = &["have", "haven't", "do", "don't", "can"];
const PAST: &[&str] = &["had", "hadn't", "did", "didn't"];
const FUTURE: &[&str] = &["will", "won't", "shall", "shan't"];
/// Words after which a bare verb is no tense of its own ("could open", "did open", "to open").
const BEFORE_BARE: &[&str] = &[
    "to", "will", "won't", "shall", "shan't", "would", "wouldn't", "could", "couldn't", "should", "shouldn't", "can", "can't", "cannot", "may", "might", "must", "mustn't", "do", "don't", "does", "doesn't", "did",
    "didn't", "let", "lets", "make", "makes", "made", "help", "helped", "see", "saw", "hear", "heard", "watch", "watched", "feel", "felt", "if", "lest", "that",
];
const SUBJECTS: &[&str] = &["i", "you", "we", "they", "he", "she", "it", "who"];
const PLURAL_SUBJECTS: &[&str] = &["i", "you", "we", "they"];
const DETERMINERS: &[&str] = &["the", "a", "an", "his", "her", "its", "their", "my", "your", "our", "these", "those", "this", "some", "any", "no", "two", "three", "many", "few", "of", "in", "on", "with", "for", "from", "by", "at"];

/// Pasts that Harper's dictionary holds without saying they are past (3.2.0).
const PASTS: &[&str] = &[
    "bled", "burnt", "clung", "dealt", "dug", "fed", "fled", "flung", "forgave", "froze", "ground", "hid", "leant", "leapt", "learnt", "lent", "shone", "shrank", "smelt", "spat", "spelt", "spilt", "sprang", "strode", "stuck", "stung", "swore", "swung",
    "tore", "woke",
];
/// The same word in the past and the present, so it says nothing (those Harper doesn't label as both).
const UNCHANGING: &[&str] = &["burst", "cast", "split", "upset", "beat", "bet", "quit", "shed", "thrust"];
/// Words a clause can open after.
const JOINS: &[&str] = &["and", "but", "as", "when", "while", "that", "because", "if", "then", "so", "where", "until", "before", "after", "though", "although"];
const OWNERS: &[&str] = &["the", "a", "an", "his", "her", "its", "their", "my", "your", "our", "these", "those", "this", "that", "two", "three", "some", "many", "few", "no", "every", "each"];

/// Past forms that, after "was", mostly say how someone is rather than what was done to them. "By" straight after makes it passive again.
const STATES: &[&str] = &[
    "accustomed", "advanced", "afraid", "amazed", "amused", "annoyed", "ashamed", "astonished", "bored", "broke", "come", "complicated", "concerned", "confused", "contented", "crowded", "deceased", "dedicated", "delighted", "depressed",
    "determined", "disappointed", "disgusted", "distressed", "done", "drunk", "embarrassed", "engaged", "excited", "exhausted", "experienced", "finished", "frightened", "frustrated", "gone", "grown", "haunted", "horrified", "inclined",
    "intrigued", "interested", "irritated", "left", "limited", "lost", "married", "mistaken", "overjoyed", "pleased", "prepared", "puzzled", "qualified", "related", "relaxed", "relieved", "retired", "satisfied", "scared", "scattered", "shocked", "shut",
    "startled", "stunned", "supposed", "surprised", "terrified", "thrilled", "tired", "torn", "troubled", "unconcerned", "upset", "used", "worn", "worried",
];

struct Word<'a> {
    from: usize,
    to: usize,
    text: String,
    capital: bool,
    data: Option<&'a DictWordMetadata>,
}

impl Word<'_> {
    fn is(&self, list: &[&str]) -> bool {
        list.contains(&self.text.as_str())
    }
    fn adverb(&self) -> bool {
        self.text == "not" || self.text == "never" || (self.text.ends_with("ly") && self.data.is_some_and(|d| d.is_adverb())) || ["just", "still", "also", "always", "often", "then", "now", "only", "soon", "once", "almost", "all", "both"].contains(&self.text.as_str())
    }
    fn has(&self, test: fn(&DictWordMetadata) -> bool) -> bool {
        self.data.is_some_and(test)
    }
    fn past(&self) -> bool {
        self.is(PASTS) || self.has(|d| d.is_verb_past_form() || d.is_verb_simple_past_form())
    }
    /// The bare verb, as in "they walk", and not also a past ("they put").
    fn bare(&self) -> bool {
        !self.is(PASTS) && !self.is(UNCHANGING) && self.has(|d| d.is_verb_lemma())
    }
    fn participle(&self) -> bool {
        (self.is(PASTS) && !self.is(&["forgave", "froze", "hid", "shrank", "sprang", "strode", "swore", "tore", "woke"])) || self.has(|d| d.is_verb_past_form() || d.is_verb_past_participle_form() || d.is_verb_preterite_and_participle_form())
    }
    fn is_noun(&self) -> bool {
        self.has(|d| d.is_noun() || d.is_proper_noun())
    }
    fn is_adjective(&self) -> bool {
        self.has(|d| d.is_adjective())
    }
}

/// The text cut into runs of words with nothing but spaces between them; a comma, a dash or a full stop ends a run.
fn runs<'a>(document: &'a Document, source: &[char]) -> Vec<Vec<Word<'a>>> {
    let mut out: Vec<Vec<Word>> = vec![vec![]];
    for token in document.get_tokens() {
        let Token { span, kind } = token;
        match kind {
            TokenKind::Word(data) => {
                let text: String = span.get_content(source).iter().collect();
                out.last_mut().unwrap().push(Word { from: span.start, to: span.end, capital: text.starts_with(char::is_uppercase), text: text.to_lowercase().replace('’', "'"), data: data.as_ref() });
            }
            TokenKind::Space(_) | TokenKind::Newline(1) => {}
            _ => out.push(vec![]),
        }
    }
    out.retain(|r| !r.is_empty());
    out
}

#[derive(Clone, Copy, PartialEq)]
enum Subject {
    One,
    Several,
}

/// The subject that ends just before `i`, when it is plain that it is one: a name, or "the old man" at the start of a clause. Pronouns are dealt with
/// where they are met. "By the boat lights" gives none, as its "the" isn't where a clause starts.
fn subject(run: &[Word], i: usize) -> Option<Subject> {
    let (at, w) = before(run, i)?;
    let opens = |j: usize| j == 0 || run[j - 1].is(JOINS);
    let ordinary = w.has(|d| d.is_noun() && !d.is_proper_noun() || d.is_adjective() || d.is_verb() || d.is_determiner() || d.is_adverb() || d.is_pronoun() || d.is_conjunction() || d.preposition);
    if w.capital && !ordinary {
        return Some(if at >= 2 && run[at - 1].text == "and" && run[at - 2].capital { Subject::Several } else { Subject::One });
    }
    if !w.is_noun() || w.is(OWNERS) {
        return None;
    }
    // Back over "old" and "harbour" to "the".
    let owner = (at.saturating_sub(3)..at).rev().take_while(|&j| run[j].is(OWNERS) || run[j].is_adjective() || run[j].is_noun()).find(|&j| run[j].is(OWNERS))?;
    if owner > 1 && run[owner - 1].text == "of" {
        return subject(run, owner - 1); // "the captain of the ship": it is the captain who acts
    }
    if !opens(owner) {
        return None;
    }
    Some(if w.has(|d| d.is_plural_noun()) && !w.has(|d| d.is_singular_noun()) { Subject::Several } else { Subject::One })
}

/// Whether the clause's verb comes just after `i`, so the word at `i` is a noun ("the garden walks were"). A verb straight after "and" is another's.
fn verb_follows(run: &[Word], i: usize) -> bool {
    let verb = |n: &Word| n.is(BE_PAST) || n.is(BE_PRESENT) || n.is(HAVE) || n.past() && !n.has(|d| d.is_verb_lemma());
    for j in i + 1..run.len().min(i + 4) {
        if verb(&run[j]) {
            return !run[j - 1].is(&["and", "but", "then"]);
        }
    }
    false
}

/// The word before `i`, passing over adverbs.
fn before<'a, 'b>(run: &'b [Word<'a>], i: usize) -> Option<(usize, &'b Word<'a>)> {
    run[..i].iter().enumerate().rev().find(|(_, w)| !w.adverb())
}

fn form(run: &[Word], i: usize) -> Option<(VerbForm, usize)> {
    use VerbForm::*;
    let w = &run[i];
    let prev = before(run, i);
    let prev_is = |list: &[&str]| prev.is_some_and(|(_, p)| p.is(list));
    // "She's", "it's", "they're", "I'll": the verb is in the ending.
    if let Some((subject, ending)) = w.text.split_once('\'') {
        let known = SUBJECTS.contains(&subject) || ["that", "there", "here", "what", "where"].contains(&subject);
        match ending {
            "s" | "re" | "ve" | "m" if known => return Some((Present, w.from)),
            "ll" if known => return Some((Future, w.from)),
            _ => {}
        }
    }
    if w.is(BE_PRESENT) || w.is(PRESENT) {
        return Some((Present, w.from));
    }
    if w.is(FUTURE) {
        // "Will" the name, "his will": only after a subject, or before one ("Will she come?").
        let asked = run.get(i + 1).is_some_and(|n| n.is(SUBJECTS));
        let noun = prev_is(DETERMINERS) || (w.capital && !asked);
        return (!noun && (prev.is_some() || asked)).then_some((Future, w.from));
    }
    if w.is(BE_PAST) || w.is(PAST) {
        return Some((Past, w.from));
    }
    if w.is(BE_OTHER) || w.is(HAVE) && !w.is(PRESENT_WITH_SUBJECT) {
        return None;
    }
    // A subject that is itself what another verb acts on ("let you go", "did they know") has no bearing on the next verb's tense.
    let pronoun = prev.filter(|(_, p)| p.is(SUBJECTS)).is_some_and(|(at, _)| before(run, at).map_or(true, |(_, b)| !b.is(BEFORE_BARE) || b.is(&["that"])));
    if w.is(PRESENT_WITH_SUBJECT) {
        return (pronoun && prev_is(PLURAL_SUBJECTS) || subject(run, i) == Some(Subject::Several) || w.is(&["can"]) && prev.is_some_and(|(_, p)| (p.is_noun() || p.is(SUBJECTS)) && !p.is(DETERMINERS))).then_some((Present, w.from));
    }
    if w.is(UNCHANGING) {
        return None;
    }
    let lemma = !w.is(PASTS) && w.has(|d| d.is_verb_lemma());
    if w.past() && !lemma {
        if prev_is(HAVE) || prev_is(BE_PAST) || prev_is(BE_PRESENT) || prev_is(BE_OTHER) || prev_is(GET) {
            return None;
        }
        // "The opened door", "covered in mud": a past form that could be describing something needs its subject in view.
        let describing = w.participle() || w.is_adjective() || w.is_noun();
        let noun_before = prev.is_some_and(|(_, p)| p.is_noun() && !p.is(DETERMINERS) && !p.past());
        return (!describing || prev_is(SUBJECTS) || noun_before || prev_is(&["and", "but", "then"])).then_some((Past, w.from));
    }
    if w.has(|d| d.is_verb_third_person_singular_present_form()) {
        let sure = prev_is(&["he", "she", "it", "who"]) || !w.is_noun();
        // "The boy walks": a word that can be a noun is a verb when a subject is straight before it, and no verb follows.
        let after_noun = subject(run, i) == Some(Subject::One) && !run.get(i + 1).is_some_and(|n| n.text == "of");
        let verb_follows = verb_follows(run, i);
        // "She walked to the door and opens it".
        let after_and = prev.is_some_and(|(at, p)| p.is(&["and", "but", "then"]) && at > 0) && run.get(i + 1).is_some_and(|n| n.is(&["the", "a", "an", "his", "her", "it", "him", "them", "my", "their", "its", "up", "down", "out", "off", "away", "to", "at", "into"]));
        return (!prev_is(DETERMINERS) && (sure || (after_noun || after_and) && !verb_follows)).then_some((Present, w.from));
    }
    let several = || subject(run, i) == Some(Subject::Several) && !verb_follows(run, i);
    if w.bare() && !w.past() && !w.is(SUBJECTS) && (pronoun && prev_is(PLURAL_SUBJECTS) || several()) {
        let other = w.has(|d| d.is_adverb() || d.preposition || d.is_determiner() || d.is_conjunction() || d.is_pronoun());
        return (!other).then_some((Present, w.from));
    }
    None
}

fn passive(run: &[Word], i: usize) -> Option<Passive> {
    let be = &run[i];
    let got = be.is(GET);
    if !(got || be.is(BE_PAST) || be.is(BE_PRESENT) || be.is(BE_OTHER)) {
        return None;
    }
    let at = (i + 1..run.len()).find(|&j| !(run[j].adverb() || j == i + 1 && run[j].is(BE_OTHER)))?;
    if at - i > 4 || run[i + 1..at].iter().any(|w| w.is(BE_OTHER)) {
        return None; // "was being opened" is found at "being"
    }
    let w = &run[at];
    if !w.participle() || w.is(HAVE) || w.is(GET) || w.is(BE_OTHER) || w.has(|d| d.preposition || d.is_determiner()) {
        return None;
    }
    let by = run.get(at + 1).is_some_and(|n| n.text == "by");
    if w.is(STATES) && !by {
        return None;
    }
    Some(Passive { from: be.from, to: w.to })
}

/// The verbs and the passives, in characters.
pub fn find(document: &Document, source: &[char]) -> (Vec<Verb>, Vec<Passive>) {
    let (mut verbs, mut passives) = (vec![], vec![]);
    for run in runs(document, source) {
        let first = verbs.len();
        for i in 0..run.len() {
            if let Some((form, from)) = form(&run, i) {
                verbs.push(Verb { from, to: run[i].to, form });
            } else if i > 0 && run[i - 1].text == "and" && run[i].has(|d| d.is_verb_third_person_singular_present_form()) && verbs[first..].iter().any(|v| v.form == VerbForm::Present) && i + 1 == run.len() {
                // "The old man takes his hat and leaves."
                verbs.push(Verb { from: run[i].from, to: run[i].to, form: VerbForm::Present });
            }
            passives.extend(passive(&run, i));
        }
    }
    (verbs, passives)
}

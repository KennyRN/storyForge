//! What the helper knows: Harper's spelling and grammar, and, from Harper's word labels, the verbs and the passives of a text.
//! Every place is `[from, to)` in UTF-16 units, as the window's editor counts.
mod verbs;

use std::collections::HashSet;
use std::sync::Arc;

use harper_core::linting::{Lint, LintGroup, LintKind, Suggestion};
use harper_core::parsers::{Markdown, MarkdownOptions};
use harper_core::spell::{FstDictionary, MergedDictionary, MutableDictionary};
use harper_core::{Dialect, DictWordMetadata, Document};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

pub use verbs::{Passive, Verb, VerbForm};

/// Raised when a request or an answer changes shape, so an app and a helper of different ages can tell.
pub const PROTOCOL: u32 = 1;
/// The most suggestions sent for one find.
const MOST_SUGGESTIONS: usize = 3;

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "lowercase")]
enum Request {
    Hello,
    Check {
        text: String,
        /// The author's own words: names and the word list. They count as spelt correctly.
        #[serde(default)]
        words: Vec<String>,
    },
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Find {
    pub from: usize,
    pub to: usize,
    pub message: String,
    pub suggestions: Vec<String>,
}

#[derive(Serialize, Debug, Default)]
pub struct Report {
    pub spelling: Vec<Find>,
    pub grammar: Vec<Find>,
    pub verbs: Vec<Verb>,
    pub passives: Vec<Passive>,
}

/// Holds Harper between requests: making it takes about half a second, a check after that a few milliseconds.
#[derive(Default)]
pub struct Checker {
    made: Option<(Vec<String>, Arc<MergedDictionary>, LintGroup)>,
}

/// Answers one request line. A request it can't read is answered with an error, never with silence.
pub fn answer(checker: &mut Checker, line: &str) -> Value {
    match serde_json::from_str::<Request>(line) {
        Ok(Request::Hello) => json!({ "ok": { "protocol": PROTOCOL, "version": env!("CARGO_PKG_VERSION") } }),
        Ok(Request::Check { text, words }) => json!({ "ok": checker.check(&text, words) }),
        Err(e) => json!({ "err": e.to_string() }),
    }
}

/// Harper's plain mistakes that it files among its matters of taste, as "miscellaneous" or "punctuation" ("an mistake", "bigger then", "its cold").
const ALSO_GRAMMAR: [&str; 9] = [
    "AnA",
    "CorrectNumberSuffix",
    "DoubleModal",
    "ElsePossessive",
    "ItsContraction",
    "QuantifierNeedsOf",
    "SinceDuration",
    "ThenThan",
    "WinPrize",
];

/// Which list a Harper find goes in. Matters of taste (style, readability, repetition) are left out: the app has its own tools for those, and
/// a novelist's choices aren't errors.
fn is_grammar(rule: &str, kind: LintKind) -> bool {
    use LintKind::*;
    ALSO_GRAMMAR.contains(&rule) || matches!(kind, Agreement | BoundaryError | Eggcorn | Grammar | Malapropism | Nonstandard | Typo | Usage | WordChoice | WordOrder)
}

/// The UTF-16 place of every character, and of the end.
fn utf16_places(chars: &[char]) -> Vec<usize> {
    let mut at = 0;
    let mut out = Vec::with_capacity(chars.len() + 1);
    for c in chars {
        out.push(at);
        at += c.len_utf16();
    }
    out.push(at);
    out
}

fn suggestions(lint: &Lint, source: &[char]) -> Vec<String> {
    let original: String = lint.span.get_content(source).iter().collect();
    let mut seen = HashSet::new();
    lint.suggestions
        .iter()
        .map(|s| match s {
            Suggestion::ReplaceWith(v) => v.iter().collect::<String>(),
            Suggestion::InsertAfter(v) => format!("{original}{}", v.iter().collect::<String>()),
            Suggestion::Remove => String::new(),
        })
        .filter(|s| *s != original && seen.insert(s.clone()))
        .take(MOST_SUGGESTIONS)
        .collect()
}

impl Checker {
    fn prepare(&mut self, mut words: Vec<String>) {
        words.sort();
        words.dedup();
        if self.made.as_ref().is_some_and(|(have, _, _)| *have == words) {
            return;
        }
        let mut own = MutableDictionary::new();
        for entry in &words {
            // A name of several words is known word by word, as it is met in the text.
            for word in entry.split(|c: char| !c.is_alphanumeric() && c != '\'' && c != '’').filter(|w| !w.is_empty()) {
                let plain = word.replace('’', "'");
                own.append_word_str(&plain, DictWordMetadata::default());
                own.append_word_str(&format!("{plain}'s"), DictWordMetadata::default());
            }
        }
        let mut all = MergedDictionary::new();
        all.add_dictionary(FstDictionary::curated());
        all.add_dictionary(Arc::new(own));
        let all = Arc::new(all);
        let linter = LintGroup::new_curated(all.clone(), Dialect::British);
        self.made = Some((words, all, linter));
    }

    pub fn check(&mut self, text: &str, words: Vec<String>) -> Report {
        self.prepare(words);
        let (_, dictionary, linter) = self.made.as_mut().expect("just made");
        let document = Document::new(text, &Markdown::new(MarkdownOptions::default()), dictionary.as_ref());
        let source: Vec<char> = text.chars().collect();
        let places = utf16_places(&source);
        let place = |i: usize| places[i.min(source.len())];

        let mut report = Report::default();
        let mut lints: Vec<(String, Lint)> =
            linter.organized_lints(&document).into_iter().flat_map(|(rule, found)| found.into_iter().map(move |l| (rule.clone(), l))).collect();
        lints.sort_by_key(|(_, l)| (l.span.start, l.priority, l.span.end));
        for (rule, lint) in &lints {
            let list = match lint.lint_kind {
                LintKind::Spelling => &mut report.spelling,
                kind if is_grammar(rule, kind) => &mut report.grammar,
                _ => continue,
            };
            let (from, to) = (place(lint.span.start), place(lint.span.end));
            // Two rules on the same words: the first is the more important.
            if list.last().is_some_and(|f| from < f.to) {
                continue;
            }
            list.push(Find { from, to, message: lint.message.clone(), suggestions: suggestions(lint, &source) });
        }
        let (verbs, passives) = verbs::find(&document, &source);
        report.verbs = verbs.into_iter().map(|v| Verb { from: place(v.from), to: place(v.to), ..v }).collect();
        report.passives = passives.into_iter().map(|p| Passive { from: place(p.from), to: place(p.to) }).collect();
        report
    }
}

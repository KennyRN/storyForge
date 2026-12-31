//! The rows of Edit ▸ Special Characters: labels for the app's own menu items, never a path and never written anywhere.

/// The settings' own limit on the list, and on one character (an accent or an emoji can be several code points).
const MAX_CHARACTERS: usize = 100;
const MAX_LENGTH: usize = 8;

/// The list the window gave, cleaned: no control characters, nothing empty or longer than one visible character can be, no repeats, at most 100.
pub fn clean(given: &[String]) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for ch in given {
        let ch = ch.trim();
        if ch.is_empty() || ch.encode_utf16().count() > MAX_LENGTH || ch.chars().any(char::is_control) || out.iter().any(|x| x == ch) {
            continue;
        }
        out.push(ch.to_string());
        if out.len() == MAX_CHARACTERS {
            break;
        }
    }
    out
}

/// What the row shows: an ampersand is doubled, because a menu takes a single one as the mark of a key.
pub fn label(ch: &str) -> String {
    ch.replace('&', "&&")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_the_projects_characters_in_order_and_nothing_that_is_not_one() {
        let given: Vec<String> = ["æ", " Æ ", "", "æ", "\u{7}", "far too long", "≠", "e\u{301}"].iter().map(|s| s.to_string()).collect();
        assert_eq!(clean(&given), ["æ", "Æ", "≠", "e\u{301}"]);
    }

    #[test]
    fn stops_at_the_settings_own_limit() {
        let given: Vec<String> = (0..300u32).filter_map(|i| char::from_u32(0x4e00 + i)).map(String::from).collect();
        assert_eq!(clean(&given).len(), 100);
    }

    #[test]
    fn an_ampersand_shows_as_itself() {
        assert_eq!(label("&"), "&&");
        assert_eq!(label("æ"), "æ");
    }
}

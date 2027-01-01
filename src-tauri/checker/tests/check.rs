use storyforge_checker::{answer, Checker, Report, VerbForm};

fn check(text: &str) -> Report {
    thread_local!(static C: std::cell::RefCell<Checker> = std::cell::RefCell::new(Checker::default()));
    C.with(|c| c.borrow_mut().check(text, vec!["Berwyn".into(), "Zoë Åberg".into()]))
}
fn at(text: &str, from: usize, to: usize) -> String {
    String::from_utf16(&text.encode_utf16().skip(from).take(to - from).collect::<Vec<_>>()).unwrap()
}
fn verbs(text: &str, form: VerbForm) -> Vec<String> {
    check(text).verbs.iter().filter(|v| v.form == form).map(|v| at(text, v.from, v.to)).collect()
}
fn passives(text: &str) -> Vec<String> {
    check(text).passives.iter().map(|p| at(text, p.from, p.to)).collect()
}

#[test]
fn spelling_finds_a_mistake_and_leaves_british_words_and_the_authors_names_alone() {
    let text = "The colour was grey 🙂 and Berwyn’s hat was definately Zoë Åberg's.";
    let r = check(text);
    let found: Vec<_> = r.spelling.iter().map(|f| (at(text, f.from, f.to), f.suggestions[0].clone())).collect();
    assert_eq!(found, [("definately".to_string(), "definitely".to_string())]);
}

#[test]
fn grammar_finds_wrong_verb_forms() {
    for (text, wrong) in [("He had went home.", "went"), ("She could of stayed.", "of"), ("This is an mistake.", "an"), ("Its a cold day.", "Its"), ("It was bigger then a house.", "then")] {
        let r = check(text);
        assert!(r.grammar.iter().any(|f| at(text, f.from, f.to).contains(wrong)), "{text}: {:?}", r.grammar);
    }
    assert_eq!(check("She walked to the door and opened it.").grammar, []);
}

#[test]
fn present_verbs_in_a_past_story() {
    for (text, want) in [
        ("She walked to the door and opens it.", vec!["opens"]),
        ("He looks at her and smiled.", vec!["looks"]),
        ("They walk down the lane.", vec!["walk"]),
        ("The boy runs to the gate.", vec!["runs"]),
        ("It is cold and she's tired.", vec!["is", "she's"]),
        ("Jane doesn’t know.", vec!["doesn’t"]),
        ("The road has gone.", vec!["has"]),
        ("Jane smiles and turned away.", vec!["smiles"]),
        ("Jane stands by the gate.", vec!["stands"]),
        ("The old man takes his hat and leaves.", vec!["takes", "leaves"]),
        ("The captain of the ship gives an order.", vec!["gives"]),
        ("The men run down the hill.", vec!["run"]),
        ("The horses stand in the field.", vec!["stand"]),
    ] {
        assert_eq!(verbs(text, VerbForm::Present), want, "{text}");
    }
}

#[test]
fn nothing_present_in_plain_past_narration() {
    for text in [
        "She walked to the door and opened it.",
        "He could open the gate, but he did not want to go.",
        "She let them walk down the lane and watched you go.",
        "The walks were long and the boats lay on the sand.",
        "Her looks had gone, and his plans were in ruins.",
        "He put the book down and read the letters.",
        "The lights of the town shone on the waves.",
        "Did they know? Could she see the hills?",
        "The men found the boat and the women put it away.",
        "By the harbour lights she saw the garden walks.",
        "The garden walks and lawns were green.",
        "The garden gates were open and the dog barks had stopped.",
        "The boats cast off, and the crews split the catch.",
        "There were houses, boats at the quay, and hills to the north.",
        "She picked up the sticks and leaves.",
        "Two guards stood by the doors and the steps.",
    ] {
        assert_eq!(verbs(text, VerbForm::Present), Vec::<String>::new(), "{text}");
    }
}

#[test]
fn past_verbs_and_will() {
    assert_eq!(verbs("She walked to the door and opens it.", VerbForm::Past), ["walked"]);
    assert_eq!(verbs("The lantern swung and the boys fled.", VerbForm::Past), ["swung", "fled"]);
    assert_eq!(verbs("The opened door creaks.", VerbForm::Past), Vec::<String>::new());
    assert_eq!(verbs("He knew that she will come.", VerbForm::Future), ["will"]);
    assert_eq!(verbs("His will was strong. Will walked home.", VerbForm::Future), Vec::<String>::new());
}

#[test]
fn passives_are_found_and_states_are_not() {
    for (text, want) in [
        ("The door was opened by Jane.", vec!["was opened"]),
        ("The letters had been burned.", vec!["been burned"]),
        ("He got hit by the rope.", vec!["got hit"]),
        ("The boat was slowly being mended.", vec!["being mended"]),
        ("They were not seen.", vec!["were not seen"]),
        ("She was surprised by the noise.", vec!["was surprised"]),
    ] {
        assert_eq!(passives(text), want, "{text}");
    }
    for text in ["She was tired.", "He was gone.", "They were married.", "She was worried about the boat.", "He was running home.", "She was a good cook.", "He had opened the door.", "She got up.", "He was in the red room."] {
        assert_eq!(passives(text), Vec::<String>::new(), "{text}");
    }
}

#[test]
fn a_line_it_cannot_read_gets_an_error_and_hello_says_which_version() {
    let mut c = Checker::default();
    assert!(answer(&mut c, "nonsense").get("err").is_some());
    assert_eq!(answer(&mut c, r#"{"op":"hello"}"#)["ok"]["protocol"], 1);
}

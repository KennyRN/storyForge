//! The app's side of the conversation (`storyforge_fs::checker`) with the real helper.
use std::path::Path;
use std::time::Duration;

use storyforge_fs::checker::CheckerClient;

const HELPER: &str = env!("CARGO_BIN_EXE_storyforge-checker");

#[test]
fn it_answers_again_and_again_and_starts_afresh_after_being_stopped() {
    let client = CheckerClient::new(Path::new(HELPER));
    for text in ["He recieve it.\nA second line.", "Fine."] {
        let report = client.check(text, &[]).unwrap();
        assert_eq!(report["spelling"].as_array().unwrap().len(), usize::from(text.contains("recieve")));
    }
    client.stop();
    assert!(client.check("Fine.", &["Berwyn".into()]).is_ok());
}

#[test]
fn a_missing_helper_is_an_error_not_a_crash() {
    let e = CheckerClient::new(Path::new("/nowhere/storyforge-checker")).check("Fine.", &[]).unwrap_err();
    assert_eq!(serde_json::to_value(&e).unwrap()["code"], "CHECKER");
}

#[cfg(unix)]
#[test]
fn a_helper_that_never_answers_is_given_up_on() {
    // `cat` with nothing to say but what it is told: its echo is no answer, and `sleep` says nothing at all.
    let client = CheckerClient::new(Path::new("/bin/cat")).with_patience(Duration::from_millis(200));
    assert!(client.check("Fine.", &[]).is_err());
}

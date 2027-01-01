//! The checking helper. One JSON request per line on stdin, one JSON answer per line on stdout, until stdin closes (the app that started it has
//! gone). It reads no file, writes no file and opens no connection: the text comes in on stdin and only places in it go out.
//! It is a program of its own, not part of the app, so that another app of the family can use the same copy (docs/checker.md).
use std::io::{BufRead, Write};

use storyforge_checker::{answer, Checker};

fn main() {
    let mut checker = Checker::default();
    let stdin = std::io::stdin();
    let mut out = std::io::stdout();
    for line in stdin.lock().lines() {
        let Ok(line) = line else { break };
        if line.trim().is_empty() {
            continue;
        }
        if writeln!(out, "{}", answer(&mut checker, &line)).and_then(|_| out.flush()).is_err() {
            break;
        }
    }
}

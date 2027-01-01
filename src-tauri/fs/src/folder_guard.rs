//! The write guards for an ordinary folder of markdown files: documentForge's, and Story Studio's for an ideas folder. This is the
//! Rust twin of `shared/folder/folderGuard.ts`: both must give every row of `test/guard-spec/folder-guard.json` and
//! `ideas-guard.json` its expected result.
//!
//! In documentForge two things may be written, and nothing else: the text of a markdown document that already exists
//! (compare-then-write), and a new recovery file. In an ideas folder a new document may be made as well. storyForge's guard (`guard.rs`) is separate and unchanged by anything here.
use crate::guard::{Decision, GuardOp};
use crate::paths::{is_hidden_path, resolve_path};

/// Where text that can't be saved safely is kept, inside the folder. Create-only: nothing in it is ever edited or overwritten.
pub const RECOVERY_ROOT: &str = "_df-recovery";
/// storyForge's own data, in case the folder is a storyForge project: documentForge leaves it alone.
const STORYFORGE_ROOTS: [&str; 2] = ["_backstage", "_sf-backup"];
/// Other people's documents, installed by a tool: neither listed nor edited.
const INSTALLED: &str = "node_modules";

/// Whether the name is a markdown document's.
pub fn is_document_name(name: &str) -> bool {
    let key = name.to_lowercase();
    key.ends_with(".md") || key.ends_with(".markdown")
}

/// Not listed and never edited: anything hidden (`.git/`, `.obsidian/`, temporary files) and anything a tool installed.
pub fn is_ignored(path: &str) -> bool {
    is_hidden_path(path) || path.split('/').any(|s| s.to_lowercase() == INSTALLED)
}

fn refuse(reason: impl Into<String>) -> Decision {
    Decision::Refuse(reason.into())
}

fn check_edit(raw: &str) -> Decision {
    let Some(p) = resolve_path(raw).filter(|p| !p.is_empty()) else { return refuse(format!("\"{raw}\" is not a safe relative path")) };
    if is_ignored(&p) {
        return refuse("hidden files and node_modules are left alone");
    }
    let first = p.split('/').next().unwrap_or("").to_lowercase();
    if first == RECOVERY_ROOT {
        return refuse("recovery files are kept as they are");
    }
    if STORYFORGE_ROOTS.contains(&first.as_str()) {
        return refuse("Story Studio's own data is left alone");
    }
    if !is_document_name(&p) {
        return refuse("only markdown documents (.md and .markdown) are edited");
    }
    Decision::Allow
}

fn check_recovery(raw: &str) -> Decision {
    let Some(p) = resolve_path(raw) else { return refuse(format!("\"{raw}\" is not a safe relative path")) };
    if p.starts_with(&format!("{RECOVERY_ROOT}/")) && p.to_lowercase().ends_with(".md") && !is_hidden_path(&p) {
        Decision::Allow
    } else {
        refuse(format!("recovery files are {RECOVERY_ROOT}/<name>.md"))
    }
}

pub fn check_folder_guard(op: &GuardOp) -> Decision {
    match op {
        GuardOp::ProseWrite(path) => check_edit(path),
        GuardOp::RecoveryCreate(path) => check_recovery(path),
        _ => refuse("documentForge only saves documents and creates recovery files"),
    }
}

/// An ideas folder's rules (`ideas.rs`): documentForge's, and a new document (`.md` only) wherever one could be edited.
pub fn check_ideas_guard(op: &GuardOp) -> Decision {
    let GuardOp::CreateFile(path) = op else { return check_folder_guard(op) };
    match check_edit(path) {
        Decision::Allow if !path.to_lowercase().ends_with(".md") => refuse("a new idea is an .md file"),
        decision => decision,
    }
}

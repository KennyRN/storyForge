//! documentForge's write guard, for an ordinary folder of markdown files. This is the Rust twin of
//! `documentforge/src/folderGuard.ts`: both must give every row of `test/guard-spec/folder-guard.json` its expected result.
//!
//! Three things may be written, and nothing else: the text of a markdown document that already exists (compare-then-write), a new
//! recovery file, and a new document or folder the author asked for, under a name that is free. storyForge's guard (`guard.rs`) is separate and unchanged by anything here.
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

/// A path in the author's own part of the folder: not hidden, installed, a recovery file or storyForge's.
fn check_own(raw: &str) -> Result<String, Decision> {
    let Some(p) = resolve_path(raw).filter(|p| !p.is_empty()) else { return Err(refuse(format!("\"{raw}\" is not a safe relative path"))) };
    if is_ignored(&p) {
        return Err(refuse("hidden files and node_modules are left alone"));
    }
    let first = p.split('/').next().unwrap_or("").to_lowercase();
    if first == RECOVERY_ROOT {
        return Err(refuse("recovery files are kept as they are"));
    }
    if STORYFORGE_ROOTS.contains(&first.as_str()) {
        return Err(refuse("storyForge's own data is left alone"));
    }
    Ok(p)
}

fn check_document(raw: &str) -> Decision {
    match check_own(raw) {
        Ok(p) if is_document_name(&p) => Decision::Allow,
        Ok(_) => refuse("only markdown documents (.md and .markdown) are edited"),
        Err(refused) => refused,
    }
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
        GuardOp::ProseWrite(path) | GuardOp::NewDocument(path) => check_document(path),
        GuardOp::NewFolder(path) => check_own(path).map_or_else(|refused| refused, |_| Decision::Allow),
        GuardOp::RecoveryCreate(path) => check_recovery(path),
        _ => refuse("documentForge only saves documents, and creates documents, folders and recovery files"),
    }
}

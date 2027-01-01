//! The ideas folder (docs/ideas.md): one for the whole app, wherever the author chose. The window is offered only the folders at its
//! top level, by name; it never sends a path, and a name counts only if it is on the list. One of those folders is open at a time,
//! as a `Folder` under `check_ideas_guard`.
use std::fs;
use std::path::{Path, PathBuf};

use crate::error::{FsError, FsResult};
use crate::folder::Folder;
use crate::folder_guard::{is_ignored, RECOVERY_ROOT};
use crate::paths::{fold_key, resolve_path};

/// Names Windows keeps for itself, with or without an extension (the twin of `isReservedFileName`).
const RESERVED: [&str; 4] = ["con", "prn", "aux", "nul"];

pub struct Ideas {
    root: PathBuf,
}

/// Whether the folder is a Story Studio project: its chapters have rules of their own, so it is never opened under these.
fn is_project(dir: &Path) -> bool {
    dir.join("_backstage/storyforge").is_dir()
}

/// Why a new folder can't have this name, or `None`. The window says it in its own words first; this is the backstop.
fn name_problem(name: &str) -> Option<&'static str> {
    let stem = name.split('.').next().unwrap_or("").trim().to_lowercase();
    let numbered = (stem.starts_with("com") || stem.starts_with("lpt")) && stem.len() == 4 && matches!(stem.as_bytes()[3], b'1'..=b'9');
    if name.is_empty() || name.trim() != name || name.ends_with('.') {
        Some("a folder's name can't be empty, or start or end with a space, or end with a dot")
    } else if name.chars().any(|c| c.is_control() || "/\\<>:\"|?*".contains(c)) {
        Some("a folder's name can't have any of / \\ < > : \" | ? *")
    } else if RESERVED.contains(&stem.as_str()) || numbered {
        Some("that name is reserved by Windows")
    } else if !is_offered(name) {
        Some("that name is kept for the app or the system")
    } else {
        None
    }
}

/// Hidden folders, `node_modules` and the recovery folder aren't the author's ideas.
fn is_offered(name: &str) -> bool {
    !is_ignored(name) && name.to_lowercase() != RECOVERY_ROOT
}

impl Ideas {
    /// Any folder will do, except a whole disk and a Story Studio project or a folder inside one. Writes nothing.
    pub fn open(root: &Path) -> FsResult<Ideas> {
        let shown = root.to_string_lossy().to_string();
        let root = fs::canonicalize(root).map_err(|e| FsError::from_io(&e, &shown))?;
        if !root.is_dir() {
            return Err(FsError::new("ENOTDIR", "not a folder", Some(&shown)));
        }
        if root.parent().is_none() {
            return Err(FsError::forbidden("a whole disk can't be used: choose a folder on it", &shown));
        }
        if root.ancestors().any(is_project) {
            return Err(FsError::forbidden("that folder belongs to a Story Studio project: choose one of its own", &shown));
        }
        Ok(Ideas { root })
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    /// The names of the folders at the top level, and nothing else: no files, no links, no projects.
    pub fn folders(&self) -> FsResult<Vec<String>> {
        let mut out: Vec<String> = fs::read_dir(&self.root)
            .map_err(|e| FsError::from_io(&e, ""))?
            .filter_map(Result::ok)
            .filter(|e| e.file_type().map(|t| t.is_dir()).unwrap_or(false) && !is_project(&e.path()))
            .filter_map(|e| e.file_name().into_string().ok())
            .filter(|n| is_offered(n))
            .collect();
        out.sort();
        Ok(out)
    }

    /// Makes one new folder at the top level. Fails with EEXIST if anything has the name.
    pub fn create_folder(&self, name: &str) -> FsResult<()> {
        if let Some(why) = name_problem(name) {
            return Err(FsError::forbidden(why, name));
        }
        let name = resolve_path(name).unwrap_or_default();
        fs::create_dir(self.root.join(&name)).map_err(|e| FsError::from_io(&e, &name))
    }

    /// Opens one of the folders `folders` lists.
    pub fn open_folder(&self, name: &str) -> FsResult<Folder> {
        let listed = self.folders()?;
        let found = listed.iter().find(|n| *n == name).or_else(|| listed.iter().find(|n| fold_key(n) == fold_key(name)));
        let found = found.ok_or_else(|| FsError::new("ENOENT", "there is no such folder in the ideas folder", Some(name)))?;
        Folder::open_ideas(&self.root.join(found))
    }
}

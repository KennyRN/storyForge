//! Machine settings: things that only make sense on this computer, kept in the app's data folder
//! (on macOS `~/Library/Application Support/io.github.kennyrn.storyforge/`), never in a project.
//! The window can only read and write a short allow-list of names; each is one JSON file.
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

use crate::error::{FsError, FsResult};

pub struct MachineStore {
    dir: PathBuf,
}

fn is_hex64(s: &str) -> bool {
    s.len() == 64 && s.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// `window`, `recent`, `computer` (this Mac's random id for session files), `snapshots/<sha256 of a project path>`,
/// `project-ui/<sha256 of a project path>`, `session/<sha256 of a project path>` (the writing session in progress),
/// `leftovers/<sha256 of a project path>` (unclassifiable leftover temp files already reported).
pub fn is_allowed_name(name: &str) -> bool {
    match name.split_once('/') {
        None => name == "window" || name == "recent" || name == "computer",
        Some((folder, key)) => (folder == "snapshots" || folder == "project-ui" || folder == "session" || folder == "leftovers") && is_hex64(key),
    }
}

impl MachineStore {
    pub fn new(dir: &Path) -> MachineStore {
        MachineStore { dir: dir.to_path_buf() }
    }

    fn file(&self, name: &str) -> FsResult<PathBuf> {
        if !is_allowed_name(name) {
            return Err(FsError::forbidden("not a machine-settings name", name));
        }
        Ok(self.dir.join(format!("{name}.json")))
    }

    pub fn get(&self, name: &str) -> FsResult<Option<String>> {
        self.read(&self.file(name)?, name)
    }

    fn read(&self, path: &Path, name: &str) -> FsResult<Option<String>> {
        match fs::read_to_string(path) {
            Ok(t) => Ok(Some(t)),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(FsError::from_io(&e, name)),
        }
    }

    /// Atomic: a temp file, then a rename.
    pub fn set(&self, name: &str, text: &str) -> FsResult<()> {
        self.write(&self.file(name)?, name, text)
    }

    /// Where the ideas folder is, as the author last chose it in the native picker. Not a name the window may read or write.
    pub fn ideas_location(&self) -> Option<PathBuf> {
        let text = self.read(&self.dir.join("ideas.json"), "ideas").ok().flatten()?;
        let value: serde_json::Value = serde_json::from_str(&text).ok()?;
        value.get("location")?.as_str().map(PathBuf::from)
    }

    pub fn set_ideas_location(&self, root: &Path) -> FsResult<()> {
        let text = serde_json::json!({ "location": root.to_string_lossy() }).to_string();
        self.write(&self.dir.join("ideas.json"), "ideas", &text)
    }

    fn write(&self, path: &Path, name: &str, text: &str) -> FsResult<()> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| FsError::from_io(&e, name))?;
        }
        let tmp = path.with_extension(format!("json.{}.tmp", std::process::id()));
        let result = (|| -> std::io::Result<()> {
            let mut f = OpenOptions::new().write(true).create(true).truncate(true).open(&tmp)?;
            f.write_all(text.as_bytes())?;
            f.sync_all()?;
            crate::platform::replace_file(&tmp, path)
        })();
        if let Err(e) = result {
            let _ = fs::remove_file(&tmp);
            return Err(FsError::from_io(&e, name));
        }
        Ok(())
    }
}

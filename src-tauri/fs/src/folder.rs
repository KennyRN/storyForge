//! An ordinary folder of markdown files, for documentForge. It uses storyForge's own disk operations (`ops.rs`: atomic
//! compare-then-write, exclusive create, containment) under documentForge's rules (`folder_guard.rs`), and offers six of them:
//! list, read, save, and create a recovery file, a document or a folder. Opening writes nothing.
use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::Serialize;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};

use crate::error::{FsError, FsResult};
use crate::folder_guard::{check_folder_guard, is_document_name, is_ignored};
use crate::guard::{Decision, GuardOp};
use crate::ops::{mtime_ms, CompareOutcome, Hooks, Project};
use crate::paths::{icloud_placeholder_target, resolve_path};

/// The most files and folders listed. Past it the listing says it is cut short, rather than walking a whole disk.
pub const LIST_LIMIT: usize = 50_000;

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct FolderEntry {
    pub path: String,
    pub kind: &'static str,
    pub size: u64,
    #[serde(rename = "mtimeMs")]
    pub mtime_ms: f64,
    /// The document is in iCloud and has not been downloaded. `path` is its real name, not the stub's.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub placeholder: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Listing {
    pub entries: Vec<FolderEntry>,
    /// There was more than `LIST_LIMIT`: the rest is not listed.
    pub truncated: bool,
}

/// The largest picture read for a document.
const IMAGE_MAX_BYTES: u64 = 25 * 1024 * 1024;

pub struct Folder {
    inner: Project,
}

impl Folder {
    /// Opens any folder, whatever is in it. The root of a disk is refused.
    pub fn open(root: &Path) -> FsResult<Folder> {
        let inner = Project::open_ordinary(root)?;
        if inner.root().parent().is_none() {
            return Err(FsError::forbidden("a whole disk can't be opened: choose a folder on it", &root.to_string_lossy()));
        }
        Ok(Folder { inner })
    }

    pub fn root(&self) -> &Path {
        self.inner.root()
    }

    /// Test hooks, as `Project`'s.
    pub fn hooks_mut(&mut self) -> &mut Hooks {
        &mut self.inner.hooks
    }

    /// Every folder and markdown document, each folder before what is in it. Hidden files, `node_modules` and symbolic links are
    /// left out. A folder inside that can't be read is listed empty.
    pub fn list(&self) -> FsResult<Listing> {
        self.list_up_to(LIST_LIMIT)
    }

    pub fn list_up_to(&self, limit: usize) -> FsResult<Listing> {
        fs::read_dir(self.root()).map_err(|e| FsError::from_io(&e, ""))?;
        let mut out = Listing { entries: Vec::new(), truncated: false };
        self.walk("", limit, &mut out);
        Ok(out)
    }

    fn walk(&self, rel: &str, limit: usize, out: &mut Listing) {
        let abs = if rel.is_empty() { self.root().to_path_buf() } else { self.root().join(rel) };
        let Ok(rd) = fs::read_dir(&abs) else { return };
        let mut found: Vec<fs::DirEntry> = rd.filter_map(Result::ok).collect();
        found.sort_by_key(|e| e.file_name());
        for entry in found {
            // A name that isn't valid Unicode could never be named back to us, so it isn't offered.
            let Ok(name) = entry.file_name().into_string() else { continue };
            let Ok(meta) = fs::symlink_metadata(entry.path()) else { continue };
            if meta.file_type().is_symlink() {
                continue;
            }
            let child = if rel.is_empty() { name } else { format!("{rel}/{name}") };
            let stub_of = if meta.is_file() { icloud_placeholder_target(&child) } else { None };
            let placeholder = stub_of.is_some();
            let shown = stub_of.unwrap_or_else(|| child.clone());
            if is_ignored(&shown) || !(meta.is_dir() || (meta.is_file() && is_document_name(&shown))) {
                continue;
            }
            if out.entries.len() >= limit {
                out.truncated = true;
                return;
            }
            let kind = if meta.is_dir() { "folder" } else { "file" };
            out.entries.push(FolderEntry { path: shown, kind, size: if meta.is_dir() { 0 } else { meta.len() }, mtime_ms: mtime_ms(&meta), placeholder });
            if meta.is_dir() {
                self.walk(&child, limit, out);
                if out.truncated {
                    return;
                }
            }
        }
    }

    /// A document's text, exactly. A file that isn't UTF-8 is refused: showing it with characters replaced would invite a save that
    /// can't be made faithfully.
    pub fn read_document(&self, rel: &str) -> FsResult<String> {
        let shown = resolve_path(rel).ok_or_else(|| FsError::new("EACCES", format!("not a safe path: \"{rel}\""), Some(rel)))?;
        if !is_document_name(&shown) || is_ignored(&shown) {
            return Err(FsError::forbidden("only the folder's markdown documents (.md and .markdown) are opened", rel));
        }
        String::from_utf8(self.inner.read_bytes(rel)?).map_err(|_| FsError::forbidden("the file isn't UTF-8 text", rel))
    }

    /// A picture that a document shows, by its name and its first bytes. Hidden files and the folders left alone are refused.
    pub fn read_image(&self, rel: &str) -> FsResult<Vec<u8>> {
        let shown = resolve_path(rel).ok_or_else(|| FsError::new("EACCES", format!("not a safe path: \"{rel}\""), Some(rel)))?;
        let ext = shown.rsplit('.').next().unwrap_or_default().to_ascii_lowercase();
        if !["png", "jpg", "jpeg", "gif", "webp"].contains(&ext.as_str()) || is_ignored(&shown) {
            return Err(FsError::forbidden("only PNG, JPEG, GIF and WebP pictures are shown", rel));
        }
        let meta = fs::metadata(self.inner.reveal_target(&shown)?).map_err(|e| FsError::from_io(&e, rel))?;
        if !meta.is_file() || meta.len() > IMAGE_MAX_BYTES {
            return Err(FsError::forbidden("the picture is larger than 25 MB", rel));
        }
        let bytes = self.inner.read_bytes(&shown)?;
        let known = bytes.starts_with(b"\x89PNG") || bytes.starts_with(b"\xff\xd8\xff") || bytes.starts_with(b"GIF8") || (bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP"));
        known.then_some(bytes).ok_or_else(|| FsError::forbidden("the file isn't a picture", rel))
    }

    /// Where a file or folder really is, to show it in Finder or Explorer. It must exist inside the folder.
    pub fn reveal_target(&self, rel: &str) -> FsResult<PathBuf> {
        self.inner.reveal_target(rel)
    }

    /// Compare-then-write of a document that exists. A file marked read-only is refused, though replacing it would succeed.
    pub fn save_document(&self, rel: &str, expected: &str, text: &str) -> FsResult<CompareOutcome> {
        let abs = self.inner.read_target(rel)?;
        if fs::symlink_metadata(&abs).map(|m| m.is_file() && m.permissions().readonly()).unwrap_or(false) {
            return Err(FsError::forbidden("the file is marked read-only", rel));
        }
        self.inner.compare_write("prose-write", rel, expected, text)
    }

    /// Fails with EEXIST if the name is taken: never overwrites.
    pub fn create_recovery(&self, rel: &str, text: &str) -> FsResult<()> {
        self.inner.create_file("recovery-create", rel, text.as_bytes())
    }

    /// A new, empty document in a folder that is there. EEXIST if the name is taken: never overwrites.
    pub fn create_document(&self, rel: &str) -> FsResult<()> {
        if let Decision::Refuse(reason) = check_folder_guard(&GuardOp::NewDocument(rel.to_string())) {
            return Err(FsError::forbidden(reason, rel));
        }
        if let Some((parent, _)) = rel.rsplit_once('/') {
            self.inner.reveal_target(parent)?; // creating a file makes the folders above it, and one that has gone is not to come back
        }
        self.inner.create_file("new-document", rel, b"")
    }

    /// A new folder in a folder that is there. EEXIST if the name is taken.
    pub fn create_folder(&self, rel: &str) -> FsResult<()> {
        self.inner.create_new_folder(rel)
    }
}

/// Whether a change at this path matters to an open folder: anything the listing could show, or an iCloud stub of it. The folder
/// itself counts as nothing.
pub fn is_watched(rel: &str) -> bool {
    let Some(p) = resolve_path(rel).filter(|p| !p.is_empty()) else { return false };
    !is_ignored(&icloud_placeholder_target(&p).unwrap_or(p))
}

/// documentForge's whole command surface over a folder. `cmd` uses snake_case, arguments camelCase.
pub fn dispatch_folder(folder: &Folder, cmd: &str, args: &Value) -> FsResult<Value> {
    let arg = |key: &str| args.get(key).and_then(Value::as_str).ok_or_else(|| FsError::new("UNKNOWN", format!("missing argument \"{key}\""), None));
    match cmd {
        "list_documents" => Ok(json!(folder.list()?)),
        "read_document" => Ok(json!(folder.read_document(arg("path")?)?)),
        "read_image" => Ok(json!(STANDARD.encode(folder.read_image(arg("path")?)?))),
        "save_document" => Ok(json!(folder.save_document(arg("path")?, arg("expected")?, arg("text")?)?)),
        "create_recovery" => {
            folder.create_recovery(arg("path")?, arg("text")?)?;
            Ok(Value::Null)
        }
        "new_document" => {
            folder.create_document(arg("path")?)?;
            Ok(Value::Null)
        }
        "new_folder" => {
            folder.create_folder(arg("path")?)?;
            Ok(Value::Null)
        }
        other => Err(FsError::new("UNKNOWN", format!("unknown command {other}"), None)),
    }
}

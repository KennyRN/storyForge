//! The notebooks (folders) documentForge has open, top to bottom. Each has an id that is never used again, so a command meant for one
//! that has been closed or replaced reaches nothing. No folder is open twice, nor inside another: the same document would then have two
//! writers that know nothing of each other.
use std::path::Path;
use std::sync::Arc;

use crate::error::{FsError, FsResult};
use crate::folder::Folder;

pub struct Notebook<W> {
    pub id: u32,
    pub folder: Arc<Folder>,
    /// What lives as long as the notebook is open (the shell's watcher).
    pub held: Option<W>,
}

pub struct Notebooks<W> {
    list: Vec<Notebook<W>>,
    last_id: u32,
}

impl<W> Default for Notebooks<W> {
    fn default() -> Self {
        Notebooks { list: Vec::new(), last_id: 0 }
    }
}

/// `outer` is `inner`, or holds it. Without regard to case, as the Mac's and Windows' disks are by default.
fn holds(outer: &Path, inner: &Path) -> bool {
    let parts = |p: &Path| p.components().map(|c| c.as_os_str().to_string_lossy().to_lowercase()).collect::<Vec<_>>();
    parts(inner).starts_with(&parts(outer))
}

impl<W> Notebooks<W> {
    pub fn iter(&self) -> impl Iterator<Item = &Notebook<W>> {
        self.list.iter()
    }

    pub fn get(&self, id: u32) -> FsResult<Arc<Folder>> {
        self.list.iter().find(|n| n.id == id).map(|n| n.folder.clone()).ok_or_else(|| FsError::new("UNKNOWN", "that notebook isn't open", None))
    }

    /// Why the folder can't be opened beside the others, or in place of `replace`.
    pub fn check(&self, root: &Path, replace: Option<u32>) -> FsResult<()> {
        for n in self.list.iter().filter(|n| Some(n.id) != replace) {
            let open = n.folder.root();
            let why = match (holds(open, root), holds(root, open)) {
                (true, true) => "it is open already".to_string(),
                (true, false) => format!("it is inside {}, which is open", crate::recent::folder_name(&open.to_string_lossy())),
                (false, true) => format!("{}, which is open, is inside it", crate::recent::folder_name(&open.to_string_lossy())),
                (false, false) => continue,
            };
            return Err(FsError::new("FORBIDDEN", why, None));
        }
        Ok(())
    }

    /// Opens a notebook below the others, or in place of `replace`, and gives its id.
    pub fn open(&mut self, folder: Arc<Folder>, replace: Option<u32>) -> FsResult<u32> {
        self.check(folder.root(), replace)?;
        self.last_id += 1;
        let new = Notebook { id: self.last_id, folder, held: None };
        match self.list.iter().position(|n| Some(n.id) == replace) {
            Some(i) => self.list[i] = new,
            None => self.list.push(new),
        }
        Ok(self.last_id)
    }

    pub fn hold(&mut self, id: u32, held: W) {
        if let Some(n) = self.list.iter_mut().find(|n| n.id == id) {
            n.held = Some(held);
        }
    }

    pub fn close(&mut self, id: u32) {
        self.list.retain(|n| n.id != id);
    }

    pub fn clear(&mut self) {
        self.list.clear();
    }

    pub fn roots(&self) -> Vec<String> {
        self.list.iter().map(|n| n.folder.root().to_string_lossy().to_string()).collect()
    }
}

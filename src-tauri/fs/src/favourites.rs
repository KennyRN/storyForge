//! documentForge's favourite notebooks: the folders the author keeps to hand, in the order they were added, each with the name the app
//! shows for it. Kept as `pinned.json` (what favourites were called at first) in the app's data folder; naming one never renames the folder. Plain functions over the list, as
//! in `recent.rs`, and as there the window names an entry by its index, never by a path.
use serde::{Deserialize, Serialize};

use crate::recent::{clean_name, folder_name};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Favourite {
    pub root: String,
    /// The author's name for it. `None`: the folder's own.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
}

impl Favourite {
    pub fn shown(&self) -> String {
        self.name.clone().unwrap_or_else(|| folder_name(&self.root))
    }
}

/// What `pinned.json` holds, or an empty list when it is missing or unreadable.
pub fn parse(text: Option<&str>) -> Vec<Favourite> {
    text.and_then(|t| serde_json::from_str(t).ok()).unwrap_or_default()
}

pub fn to_text(list: &[Favourite]) -> String {
    serde_json::to_string(list).unwrap_or_default()
}

/// The list with `root` at its end. One already there keeps its place and its name.
pub fn add(mut list: Vec<Favourite>, root: &str) -> Vec<Favourite> {
    if !list.iter().any(|p| p.root == root) {
        list.push(Favourite { root: root.to_string(), name: None });
    }
    list
}

/// The list without its `index`th entry, or `None` when there is no such entry.
pub fn remove(mut list: Vec<Favourite>, index: usize) -> Option<Vec<Favourite>> {
    (index < list.len()).then(|| {
        list.remove(index);
        list
    })
}

/// Names the `index`th entry. Nothing, or the folder's own name, gives it back the folder's name.
pub fn rename(mut list: Vec<Favourite>, index: usize, name: &str) -> Option<Vec<Favourite>> {
    let entry = list.get_mut(index)?;
    let name = clean_name(name);
    entry.name = (!name.is_empty() && name != folder_name(&entry.root)).then_some(name);
    Some(list)
}

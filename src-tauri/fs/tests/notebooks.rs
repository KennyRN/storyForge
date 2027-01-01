use std::path::Path;
use std::sync::Arc;

use storyforge_fs::folder::Folder;
use storyforge_fs::notebooks::Notebooks;
use storyforge_fs::favourites::{self, Favourite};

fn folder(p: &Path) -> Arc<Folder> {
    std::fs::create_dir_all(p).unwrap();
    Arc::new(Folder::open(p).unwrap())
}

#[test]
fn no_folder_is_open_twice_nor_inside_another() {
    let dir = tempfile::tempdir().unwrap();
    let (a, inner, ab, whole) = (folder(&dir.path().join("a")), folder(&dir.path().join("a/in/side")), folder(&dir.path().join("ab")), folder(dir.path()));
    let mut books: Notebooks<()> = Notebooks::default();
    let first = books.open(a.clone(), None).unwrap();
    for (bad, why) in [(&a, "open already"), (&inner, "inside a"), (&whole, "is inside it")] {
        let e = books.open(bad.clone(), None).unwrap_err();
        assert_eq!(e.code, "FORBIDDEN");
        assert!(e.message.contains(why), "{}", e.message);
    }
    // A name that only starts the same is another folder.
    let second = books.open(ab.clone(), None).unwrap();
    // In place of the one it clashes with it may open, and takes its place in the order.
    let third = books.open(inner.clone(), Some(first)).unwrap();
    assert_eq!(books.iter().map(|n| n.id).collect::<Vec<_>>(), [third, second]);
    assert!(books.open(whole, Some(third)).is_err());
}

#[test]
fn an_id_is_never_used_again() {
    let dir = tempfile::tempdir().unwrap();
    let mut books: Notebooks<()> = Notebooks::default();
    let a = folder(&dir.path().join("a"));
    let first = books.open(a.clone(), None).unwrap();
    let again = books.open(a.clone(), Some(first)).unwrap();
    assert_ne!(first, again);
    assert!(books.get(first).is_err());
    books.close(again);
    assert!(books.get(again).is_err());
    books.clear();
    assert!(books.open(a, None).unwrap() > again);
}

#[test]
fn what_a_notebook_holds_goes_with_it() {
    let dir = tempfile::tempdir().unwrap();
    let mut books: Notebooks<Arc<()>> = Notebooks::default();
    let held = Arc::new(());
    let id = books.open(folder(&dir.path().join("a")), None).unwrap();
    books.hold(id, held.clone());
    assert_eq!(Arc::strong_count(&held), 2);
    books.open(folder(&dir.path().join("b")), Some(id)).unwrap();
    assert_eq!(Arc::strong_count(&held), 1);
}

#[test]
fn favourite_notebooks_keep_their_order_and_the_names_given_them() {
    let list = favourites::add(favourites::add(vec![], "/x/notes"), "/y/plans");
    let list = favourites::rename(list, 0, "  My\u{7} notes ").unwrap();
    let list = favourites::add(list, "/x/notes");
    assert_eq!(list.iter().map(Favourite::shown).collect::<Vec<_>>(), ["My notes", "plans"]);
    assert_eq!(favourites::parse(Some(&favourites::to_text(&list))), list);
    for none in ["", "  ", "notes"] {
        assert_eq!(favourites::rename(list.clone(), 0, none).unwrap()[0].name, None);
    }
    assert_eq!(favourites::rename(list.clone(), 0, &"x".repeat(200)).unwrap()[0].shown().len(), 80);
    assert!(favourites::rename(list.clone(), 2, "x").is_none());
    assert!(favourites::remove(list.clone(), 2).is_none());
    assert_eq!(favourites::remove(list, 0).unwrap()[0].root, "/y/plans");
    for bad in [None, Some(""), Some("{"), Some("[1]")] {
        assert!(favourites::parse(bad).is_empty());
    }
}

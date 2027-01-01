//! The ideas folder: its guard table, what it offers, and what it never touches.
use std::fs;
use std::path::Path;
use storyforge_fs::folder::{dispatch_folder, Folder};
use storyforge_fs::folder_guard::check_ideas_guard;
use storyforge_fs::guard::GuardOp;
use storyforge_fs::ideas::Ideas;
use storyforge_fs::machine::{is_allowed_name, MachineStore};

fn code<T>(r: Result<T, storyforge_fs::error::FsError>) -> String {
    r.err().map(|e| e.code).unwrap_or_default()
}

#[test]
fn the_guard_gives_every_row_its_expected_result() {
    let text = fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/../../test/guard-spec/ideas-guard.json")).unwrap();
    let table: serde_json::Value = serde_json::from_str(&text).unwrap();
    let rows = table["rows"].as_array().unwrap();
    assert!(rows.len() >= 30, "the table has shrunk: {}", rows.len());
    for r in rows {
        let op = GuardOp::from_spec(r["op"].as_str().unwrap(), r["path"].as_str(), r["from"].as_str(), r["to"].as_str(), None).unwrap();
        assert_eq!(check_ideas_guard(&op).is_allowed(), r["expect"] == "allow", "{}", r["id"]);
    }
}

#[test]
fn offers_only_the_top_level_folders_and_opening_writes_nothing() {
    let dir = tempfile::tempdir().unwrap();
    for p in ["Dragons/Deep", "Ships", ".hidden", "node_modules", "_df-recovery", "A Novel/_backstage/storyforge"] {
        fs::create_dir_all(dir.path().join(p)).unwrap();
    }
    fs::write(dir.path().join("loose.md"), "x").unwrap();
    #[cfg(unix)]
    std::os::unix::fs::symlink("/tmp", dir.path().join("Link")).unwrap();
    let ideas = Ideas::open(dir.path()).unwrap();
    assert_eq!(ideas.folders().unwrap(), ["Dragons", "Ships"]);
    for name in ["Deep", "Dragons/Deep", "..", "../x", "", ".hidden", "Link", "A Novel", "loose.md", "/tmp"] {
        assert_eq!(code(ideas.open_folder(name)), "ENOENT", "{name}");
    }
    assert!(ideas.open_folder("Dragons").unwrap().root().ends_with("Dragons"));
    assert_eq!(fs::read_dir(dir.path().join("Dragons")).unwrap().count(), 1);
}

#[test]
fn a_disk_and_a_project_are_refused_as_the_ideas_folder() {
    let dir = tempfile::tempdir().unwrap();
    fs::create_dir_all(dir.path().join("_backstage/storyforge")).unwrap();
    fs::create_dir_all(dir.path().join("Notes")).unwrap();
    assert_eq!(code(Ideas::open(dir.path())), "FORBIDDEN");
    assert_eq!(code(Ideas::open(&dir.path().join("Notes"))), "FORBIDDEN");
    assert_eq!(code(Ideas::open(&dir.path().join("gone"))), "ENOENT");
    #[cfg(unix)]
    assert_eq!(code(Ideas::open(Path::new("/"))), "FORBIDDEN");
}

#[test]
fn a_new_folder_is_made_once_and_only_at_the_top() {
    let dir = tempfile::tempdir().unwrap();
    let ideas = Ideas::open(dir.path()).unwrap();
    ideas.create_folder("Ghost Ships").unwrap();
    assert_eq!(code(ideas.create_folder("Ghost Ships")), "EEXIST");
    for bad in ["", " a", "a ", "a.", "a/b", "../a", "a\\b", ".a", "a:b", "CON", "con.old", "lpt1", "node_modules", "_DF-recovery"] {
        assert_eq!(code(ideas.create_folder(bad)), "FORBIDDEN", "{bad}");
    }
    assert_eq!(ideas.folders().unwrap(), ["Ghost Ships"]);
}

#[test]
fn a_new_idea_never_overwrites_and_document_forge_still_cannot_make_one() {
    let dir = tempfile::tempdir().unwrap();
    fs::create_dir(dir.path().join("Dragons")).unwrap();
    fs::write(dir.path().join("Dragons/Old.md"), "kept").unwrap();
    let ideas = Ideas::open(dir.path()).unwrap();
    let folder = ideas.open_folder("Dragons").unwrap();
    let make = |f: &Folder, p: &str| dispatch_folder(f, "create_document", &serde_json::json!({ "path": p }));
    make(&folder, "New.md").unwrap();
    assert_eq!(code(make(&folder, "New.md")), "EEXIST");
    assert_eq!(code(make(&folder, "Old.md")), "EEXIST");
    assert_eq!(code(make(&folder, "../Out.md")), "FORBIDDEN");
    assert_eq!(fs::read_to_string(dir.path().join("Dragons/Old.md")).unwrap(), "kept");
    assert_eq!(folder.save_document("New.md", "", "scales").unwrap().outcome, "written");
    let ordinary = Folder::open(&dir.path().join("Dragons")).unwrap();
    assert_eq!(code(make(&ordinary, "Other.md")), "FORBIDDEN");
}

#[test]
fn the_window_can_neither_read_nor_set_where_the_ideas_folder_is() {
    let dir = tempfile::tempdir().unwrap();
    let store = MachineStore::new(dir.path());
    assert_eq!(store.ideas_location(), None);
    store.set_ideas_location(Path::new("/Users/sam/Ideas")).unwrap();
    assert_eq!(store.ideas_location().unwrap(), Path::new("/Users/sam/Ideas"));
    assert!(!is_allowed_name("ideas"));
    assert_eq!(code(store.set("ideas", "{}")), "FORBIDDEN");
}

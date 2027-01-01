//! documentForge's ordinary folder: its guard table, and its operations on a real folder.
use serde::Deserialize;
use serde_json::json;
use std::fs;
use std::path::Path;
use storyforge_fs::folder::{dispatch_folder, Folder};
use storyforge_fs::folder_guard::check_folder_guard;
use storyforge_fs::guard::GuardOp;
use storyforge_fs::ops::Project;
use tempfile::TempDir;

#[derive(Deserialize)]
struct Row {
    id: String,
    op: String,
    path: Option<String>,
    from: Option<String>,
    to: Option<String>,
    expect: String,
}
#[derive(Deserialize)]
struct Table {
    rows: Vec<Row>,
}

#[test]
fn every_row_of_the_folder_table_passes() {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../test/guard-spec/folder-guard.json");
    let table: Table = serde_json::from_str(&fs::read_to_string(path).unwrap()).unwrap();
    assert!(table.rows.len() >= 87, "the table has shrunk: {}", table.rows.len());
    let failures: Vec<String> = table
        .rows
        .iter()
        .filter_map(|r| {
            let op = GuardOp::from_spec(&r.op, r.path.as_deref(), r.from.as_deref(), r.to.as_deref(), None).unwrap();
            let decision = check_folder_guard(&op);
            (decision.is_allowed() != (r.expect == "allow")).then(|| format!("{}: expected {}, got {decision:?}", r.id, r.expect))
        })
        .collect();
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

fn folder() -> (TempDir, Folder) {
    let dir = tempfile::tempdir().unwrap();
    let f = Folder::open(dir.path()).unwrap();
    (dir, f)
}
fn put(dir: &TempDir, rel: &str, text: impl AsRef<[u8]>) {
    let path = dir.path().join(rel);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, text).unwrap();
}
fn get(dir: &TempDir, rel: &str) -> String {
    fs::read_to_string(dir.path().join(rel)).unwrap()
}
fn names(dir: &Path) -> Vec<String> {
    let mut out: Vec<String> = fs::read_dir(dir).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().to_string()).collect();
    out.sort();
    out
}

#[test]
fn lists_folders_and_markdown_only_and_writes_nothing() {
    let (dir, f) = folder();
    for p in ["README.md", "docs/plan.markdown", "docs/pic.png", "empty/x.txt", ".git/a.md", "node_modules/p/README.md", ".hidden.md", "docs/.Later.md.icloud"] {
        put(&dir, p, "x");
    }
    let l = f.list().unwrap();
    let shown: Vec<(&str, &str, bool)> = l.entries.iter().map(|e| (e.path.as_str(), e.kind, e.placeholder)).collect();
    assert_eq!(shown, [("README.md", "file", false), ("docs", "folder", false), ("docs/Later.md", "file", true), ("docs/plan.markdown", "file", false), ("empty", "folder", false)]);
    assert!(!l.truncated);
    assert_eq!(names(dir.path()), [".git", ".hidden.md", "README.md", "docs", "empty", "node_modules"]);
}

#[test]
fn a_huge_folder_is_cut_short_and_says_so() {
    let (dir, f) = folder();
    for n in 0..5 {
        put(&dir, &format!("d{n}/a.md"), "x");
    }
    let cut = f.list_up_to(4).unwrap();
    assert_eq!((cut.entries.len(), cut.truncated), (4, true));
    assert!(!f.list_up_to(10).unwrap().truncated);
}

#[test]
fn saves_only_over_what_was_last_seen() {
    let (dir, f) = folder();
    put(&dir, "README.md", "one\n");
    assert_eq!(f.save_document("README.md", "one\n", "two\n").unwrap().outcome, "written");
    assert_eq!(f.save_document("README.md", "one\n", "three\n").unwrap().outcome, "conflict");
    assert_eq!(get(&dir, "README.md"), "two\n");
    assert_eq!(names(dir.path()), ["README.md"], "no temporary file is left");
    assert_eq!(f.save_document("gone.md", "", "x").unwrap_err().code, "ENOENT");
    assert_eq!(names(dir.path()), ["README.md"], "saving never makes a file");
}

#[test]
fn refuses_what_it_must_not_write_or_open() {
    let (dir, f) = folder();
    put(&dir, "notes.txt", "x");
    put(&dir, ".git/x.md", "x");
    put(&dir, "latin.md", b"caf\xe9\n");
    put(&dir, "_backstage/storyforge/project.md", "x");
    for p in ["notes.txt", ".git/x.md", "_backstage/storyforge/project.md"] {
        assert_eq!(f.save_document(p, "x", "y").unwrap_err().code, "FORBIDDEN", "{p}");
        assert_eq!(get(&dir, p), "x");
    }
    assert_eq!(f.read_document("latin.md").unwrap_err().code, "FORBIDDEN");
    assert_eq!(f.read_document("notes.txt").unwrap_err().code, "FORBIDDEN");
    assert_eq!(f.read_document(".git/x.md").unwrap_err().code, "FORBIDDEN");
    assert_eq!(f.read_document("../x.md").unwrap_err().code, "EACCES");
}

#[test]
fn a_file_marked_read_only_is_left_alone() {
    let (dir, f) = folder();
    put(&dir, "a.md", "one");
    let path = dir.path().join("a.md");
    let mut perms = fs::metadata(&path).unwrap().permissions();
    perms.set_readonly(true);
    fs::set_permissions(&path, perms.clone()).unwrap();
    assert_eq!(f.save_document("a.md", "one", "two").unwrap_err().code, "FORBIDDEN");
    assert_eq!(get(&dir, "a.md"), "one");
    #[allow(clippy::permissions_set_readonly_false)]
    perms.set_readonly(false); // so Windows can remove the temporary folder
    fs::set_permissions(&path, perms).unwrap();
}

#[test]
fn recovery_files_are_created_and_never_overwritten() {
    let (dir, f) = folder();
    f.create_recovery("_df-recovery/docs/plan 1.md", "mine").unwrap();
    assert_eq!(f.create_recovery("_df-recovery/docs/plan 1.md", "other").unwrap_err().code, "EEXIST");
    assert_eq!(get(&dir, "_df-recovery/docs/plan 1.md"), "mine");
    assert_eq!(f.create_recovery("docs/plan 1.md", "x").unwrap_err().code, "FORBIDDEN");
    assert_eq!(f.save_document("_df-recovery/docs/plan 1.md", "mine", "x").unwrap_err().code, "FORBIDDEN");
}

#[test]
fn a_new_document_or_folder_takes_only_a_free_name_in_a_folder_that_is_there() {
    let (dir, f) = folder();
    put(&dir, "a.md", "one");
    f.create_folder("Plans").unwrap();
    f.create_document("Plans/June.md").unwrap();
    assert_eq!(get(&dir, "Plans/June.md"), "");
    for e in [f.create_document("a.md"), f.create_folder("a.md"), f.create_folder("Plans")] {
        assert_eq!(e.unwrap_err().code, "EEXIST");
    }
    assert_eq!(get(&dir, "a.md"), "one");
    assert_eq!(f.create_document("gone/x.md").unwrap_err().code, "ENOENT");
    assert_eq!(f.create_folder("gone/x").unwrap_err().code, "ENOENT");
    for p in ["notes.txt", ".x.md", "_df-recovery/x.md"] {
        assert_eq!(f.create_document(p).unwrap_err().code, "FORBIDDEN", "{p}");
    }
    assert_eq!(f.create_folder("_backstage").unwrap_err().code, "FORBIDDEN");
    assert_eq!(names(dir.path()), ["Plans", "a.md"]);
}

/// Only the Mac exchanges files in one step: elsewhere there is no swapped-out file to write into.
#[cfg(target_os = "macos")]
#[test]
fn a_late_write_by_another_program_is_kept_in_documentforges_own_recovery_folder() {
    let (dir, mut f) = folder();
    put(&dir, "a.md", "one");
    f.hooks_mut().after_verify = Some(Box::new(|p| fs::write(p, "theirs, late").unwrap()));
    let r = f.save_document("a.md", "one", "two").unwrap();
    let kept = r.late_write_recovery.expect("kept");
    assert!(kept.starts_with("_df-recovery/_late-write/a "), "{kept}");
    assert_eq!((get(&dir, "a.md").as_str(), get(&dir, &kept).as_str()), ("two", "theirs, late"));
    assert!(!dir.path().join("_sf-backup").exists());
}

#[cfg(unix)]
#[test]
fn never_follows_a_link() {
    use std::os::unix::fs::symlink;
    let (dir, f) = folder();
    let outside = tempfile::tempdir().unwrap();
    fs::write(outside.path().join("x.md"), "x").unwrap();
    symlink(outside.path(), dir.path().join("linked")).unwrap();
    symlink(outside.path().join("x.md"), dir.path().join("x.md")).unwrap();
    symlink(outside.path(), dir.path().join("_df-recovery")).unwrap();
    assert!(f.list().unwrap().entries.is_empty());
    for p in ["linked/x.md", "x.md"] {
        assert!(f.read_document(p).is_err());
        assert!(f.save_document(p, "x", "y").is_err());
    }
    assert!(f.create_recovery("_df-recovery/a 1.md", "mine").is_err());
    assert!(f.create_document("linked/new.md").is_err());
    assert!(f.create_folder("linked/new").is_err());
    assert_eq!(names(outside.path()), ["x.md"]);
    assert_eq!(fs::read_to_string(outside.path().join("x.md")).unwrap(), "x");
}

#[test]
fn a_whole_disk_and_a_file_are_not_folders_to_open() {
    let dir = tempfile::tempdir().unwrap();
    let disk = dir.path().ancestors().last().unwrap();
    assert_eq!(Folder::open(disk).err().unwrap().code, "FORBIDDEN");
    fs::write(dir.path().join("a.md"), "x").unwrap();
    assert_eq!(Folder::open(&dir.path().join("a.md")).err().unwrap().code, "ENOTDIR");
    assert_eq!(Folder::open(&dir.path().join("none")).err().unwrap().code, "ENOENT");
}

#[test]
fn the_window_reaches_only_its_own_commands() {
    let (dir, f) = folder();
    put(&dir, "a.md", "one");
    for cmd in ["write_text", "write_binary", "create_file", "create_folder", "rename", "retire", "remove_temp", "compare_write", "scan"] {
        let e = dispatch_folder(&f, cmd, &json!({ "path": "a.md", "text": "x", "op": "prose-write", "expected": "one", "from": "a.md", "to": "b.md" })).unwrap_err();
        assert_eq!(e.message, format!("unknown command {cmd}"));
    }
    assert_eq!(get(&dir, "a.md"), "one");
}

/// The same folder opened by storyForge keeps storyForge's rules.
#[test]
fn storyforge_still_refuses_an_ordinary_document() {
    let (dir, _f) = folder();
    put(&dir, "README.md", "one");
    let p = Project::open(dir.path(), false).unwrap();
    assert_eq!(p.create_file("new-document", "x.md", b"").unwrap_err().code, "FORBIDDEN");
    assert_eq!(p.create_new_folder("x").unwrap_err().code, "FORBIDDEN");
    assert_eq!(p.compare_write("prose-write", "README.md", "one", "two").unwrap_err().code, "FORBIDDEN");
    assert_eq!(p.create_file("recovery-create", "_df-recovery/a 1.md", b"x").unwrap_err().code, "FORBIDDEN");
}

#[test]
fn an_open_folder_hears_of_what_it_lists_and_nothing_else() {
    use std::time::{Duration, Instant};
    use storyforge_fs::folder::is_watched;
    use storyforge_fs::watch::Batcher;
    for p in ["README.md", "docs", "docs/plan.md", "_sf-backup/x.md", "_df-recovery/plan.md", "docs/.plan.md.icloud"] {
        assert!(is_watched(p), "{p}");
    }
    for p in ["", ".git/index", "docs/.sf-tmp-1", "node_modules/a/README.md", "../outside.md"] {
        assert!(!is_watched(p), "{p}");
    }
    let now = Instant::now();
    let mut batcher = Batcher::watching(is_watched);
    batcher.push(".git/index", now);
    batcher.push("_sf-backup/x.md", now);
    let batch = batcher.poll(now + Duration::from_secs(1)).expect("a batch");
    assert_eq!(batch.paths, vec!["_sf-backup/x.md".to_string()]);
}

#[test]
fn a_picture_is_read_by_its_name_and_its_first_bytes_from_inside_the_folder_only() {
    let t = tempfile::tempdir().unwrap();
    let root = t.path().join("notes");
    std::fs::create_dir_all(root.join("pics")).unwrap();
    std::fs::create_dir_all(root.join(".git")).unwrap();
    let png = b"\x89PNG\r\n\x1a\nrest";
    for p in ["notes/pics/a.PNG", "notes/.git/a.png", "out.png", "notes/plain.txt"] {
        std::fs::write(t.path().join(p), png).unwrap();
    }
    std::fs::write(root.join("fake.png"), b"not a picture").unwrap();
    let f = Folder::open(&root).unwrap();
    assert_eq!(f.read_image("pics/a.PNG").unwrap(), png);
    for p in [".git/a.png", "../out.png", "plain.txt", "fake.png", "gone.png", "pics"] {
        assert!(f.read_image(p).is_err(), "{p}");
    }
    #[cfg(unix)]
    {
        std::os::unix::fs::symlink(t.path().join("out.png"), root.join("link.png")).unwrap();
        assert!(f.read_image("link.png").is_err());
    }
}

#[test]
fn only_web_and_email_addresses_are_opened() {
    use storyforge_fs::platform::is_web_address;
    for ok in ["https://example.com/a?b=c#d", "HTTP://a.b", "mailto:me@a.b"] {
        assert!(is_web_address(ok), "{ok}");
    }
    for bad in ["", "https://", "file:///etc/passwd", "javascript:x", "-a", "/Applications", "https://a b", "https://a\"&calc", "ssh://a.b"] {
        assert!(!is_web_address(bad), "{bad}");
    }
}

//! A line-oriented bridge to the file-system commands, for tests only: the TypeScript backend
//! contract tests run the very same Rust code the app runs. Not part of the app bundle.
//!
//! Protocol, one JSON object per line on stdin, one per line on stdout:
//!   {"open": "<absolute folder>", "readOnly": false}                  -> {"ok": true}
//!   {"openFolder": "<absolute folder>"}                               -> {"ok": true}, then documentForge's commands
//!   {"openIdeas": "<absolute folder>"}                                -> {"ok": true}, then the ideas folder's commands
//!   {"id": 1, "cmd": "read_text", "args": {"path": "a.md"}}           -> {"id": 1, "ok": <value>} | {"id": 1, "err": {...}}
use std::io::{BufRead, Write};
use storyforge_fs::api::dispatch;
use storyforge_fs::folder::{dispatch_folder, Folder};
use storyforge_fs::ideas::Ideas;
use storyforge_fs::ops::Project;

fn main() {
    let stdin = std::io::stdin();
    let mut out = std::io::stdout().lock();
    let mut project: Option<Project> = None;
    let mut folder: Option<Folder> = None;
    let mut ideas: Option<Ideas> = None;
    for line in stdin.lock().lines() {
        let Ok(line) = line else { break };
        if line.trim().is_empty() {
            continue;
        }
        let msg: serde_json::Value = match serde_json::from_str(&line) {
            Ok(v) => v,
            Err(e) => {
                let _ = writeln!(out, "{}", serde_json::json!({ "err": { "code": "UNKNOWN", "message": e.to_string() } }));
                continue;
            }
        };
        // The preview's stand-in for `peek_recent`: a folder named by its path (the preview's server names it; the app never does), no project needed.
        // The preview's stand-in for `recent_display`: the list's paths with a given home shortened to ~ (the app uses the current user's HOME).
        let reply = if let Some(list) = msg.get("displayPaths").and_then(|v| v.as_array()) {
            let id = msg.get("id").cloned().unwrap_or(serde_json::Value::Null);
            let list: Vec<String> = list.iter().filter_map(|x| x.as_str().map(str::to_string)).collect();
            serde_json::json!({ "id": id, "ok": storyforge_fs::recent::display_paths(&list, msg.get("home").and_then(|v| v.as_str())) })
        } else if let Some(root) = msg.get("peekRoot").and_then(|v| v.as_str()) {
            let id = msg.get("id").cloned().unwrap_or(serde_json::Value::Null);
            match storyforge_fs::ops::peek_root(std::path::Path::new(root)) {
                Ok(v) => serde_json::json!({ "id": id, "ok": v }),
                Err(e) => serde_json::json!({ "id": id, "err": e }),
            }
        } else if let Some(root) = msg.get("openFolder").and_then(|v| v.as_str()) {
            match Folder::open(std::path::Path::new(root)) {
                Ok(f) => {
                    folder = Some(f);
                    serde_json::json!({ "ok": true })
                }
                Err(e) => serde_json::json!({ "err": e }),
            }
        } else if let Some(root) = msg.get("openIdeas").and_then(|v| v.as_str()) {
            match Ideas::open(std::path::Path::new(root)) {
                Ok(i) => {
                    ideas = Some(i);
                    serde_json::json!({ "ok": true })
                }
                Err(e) => serde_json::json!({ "err": e }),
            }
        } else if let (Some(i), Some(cmd)) = (ideas.as_ref(), msg.get("cmd").and_then(|v| v.as_str()).filter(|c| c.starts_with("ideas_"))) {
            // As the app's shell does (src-tauri/src/lib.rs).
            let id = msg.get("id").cloned().unwrap_or(serde_json::Value::Null);
            let name = msg.pointer("/args/name").and_then(|v| v.as_str()).unwrap_or("");
            let result = match cmd {
                "ideas_folders" => i.folders().map(|f| serde_json::json!(f)),
                "ideas_create_folder" => i.create_folder(name).map(|_| serde_json::Value::Null),
                "ideas_use_folder" => i.open_folder(name).map(|f| {
                    let root = f.root().to_string_lossy().to_string();
                    folder = Some(f);
                    serde_json::json!({ "root": root, "name": storyforge_fs::recent::folder_name(&root), "watching": true })
                }),
                _ => Err(storyforge_fs::error::FsError::new("UNKNOWN", format!("unknown command {cmd}"), None)),
            };
            match result {
                Ok(v) => serde_json::json!({ "id": id, "ok": v }),
                Err(e) => serde_json::json!({ "id": id, "err": e }),
            }
        } else if let Some(f) = folder.as_ref() {
            let id = msg.get("id").cloned().unwrap_or(serde_json::Value::Null);
            match dispatch_folder(f, msg.get("cmd").and_then(|v| v.as_str()).unwrap_or(""), msg.get("args").unwrap_or(&serde_json::Value::Null)) {
                Ok(v) => serde_json::json!({ "id": id, "ok": v }),
                Err(e) => serde_json::json!({ "id": id, "err": e }),
            }
        } else if let Some(root) = msg.get("open").and_then(|v| v.as_str()) {
            match Project::open(std::path::Path::new(root), msg.get("readOnly").and_then(|v| v.as_bool()).unwrap_or(false)) {
                Ok(p) => {
                    project = Some(p);
                    serde_json::json!({ "ok": true })
                }
                Err(e) => serde_json::json!({ "err": e }),
            }
        } else {
            let id = msg.get("id").cloned().unwrap_or(serde_json::Value::Null);
            let cmd = msg.get("cmd").and_then(|v| v.as_str()).unwrap_or("");
            let args = msg.get("args").cloned().unwrap_or(serde_json::Value::Null);
            match project.as_ref() {
                None => serde_json::json!({ "id": id, "err": { "code": "UNKNOWN", "message": "no project open" } }),
                // The browser preview has no native open panel: its server names a test image to take, as the panel would.
                Some(p) if cmd == "pick_cover" => {
                    let result = args
                        .get("source")
                        .and_then(|v| v.as_str())
                        .ok_or_else(|| storyforge_fs::error::FsError::new("UNKNOWN", "no image was chosen", None))
                        .and_then(|src| std::fs::read(src).map_err(|e| storyforge_fs::error::FsError::from_io(&e, src)))
                        .and_then(|bytes| p.install_cover(args.get("target").unwrap_or(&serde_json::Value::Null), &bytes));
                    match result {
                        Ok(name) => serde_json::json!({ "id": id, "ok": name }),
                        Err(e) => serde_json::json!({ "id": id, "err": e }),
                    }
                }
                Some(p) => match dispatch(p, cmd, &args) {
                    Ok(v) => serde_json::json!({ "id": id, "ok": v }),
                    Err(e) => serde_json::json!({ "id": id, "err": e }),
                },
            }
        };
        let _ = writeln!(out, "{reply}");
        let _ = out.flush();
    }
}

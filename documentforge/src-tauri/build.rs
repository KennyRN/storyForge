/// Every command the window may call. Each is granted by name in capabilities/main.json
/// (test/documentforgeTauri.test.ts checks the lists agree and nothing else is granted).
const COMMANDS: &[&str] = &[
    "pick_folder",
    "pick_recent",
    "pick_favourite",
    "use_folder",
    "reopen_folders",
    "close_folder",
    "favourite_list",
    "favourite_notebook",
    "favourite_folder",
    "unfavourite_notebook",
    "rename_favourite",
    "list_documents",
    "read_document",
    "read_image",
    "save_document",
    "create_recovery",
    "new_document",
    "new_folder",
    "open_web_link",
    "reveal_document",
    "view_get",
    "view_set",
    "quit_ready",
];

fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(COMMANDS))).expect("failed to run tauri-build");
}

/// Every command the window may call. Each is granted by name in capabilities/main.json
/// (test/documentforgeTauri.test.ts checks the lists agree and nothing else is granted).
const COMMANDS: &[&str] = &[
    "pick_folder",
    "pick_recent",
    "use_folder",
    "list_documents",
    "read_document",
    "save_document",
    "create_recovery",
    "reveal_document",
    "view_get",
    "view_set",
    "quit_ready",
];

fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(COMMANDS))).expect("failed to run tauri-build");
}

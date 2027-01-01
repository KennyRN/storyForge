//! documentForge's desktop shell. As in storyForge, Rust owns the disk: the window reaches the open folders ("notebooks") only through
//! these commands, each naming one by its id, and a folder is chosen by the native picker, the favourites or the recent list, never by
//! a path the window sends. The disk code,
//! the watcher's batching and the quit rules are storyForge's own (`storyforge-fs`).
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc, Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime};

use notify::{RecursiveMode, Watcher};
use serde_json::{json, Value};
use storyforge_fs::error::{FsError, FsResult};
use storyforge_fs::folder::{dispatch_folder, is_watched, Folder};
use storyforge_fs::machine::MachineStore;
use storyforge_fs::notebooks::Notebooks;
use storyforge_fs::favourites::{self, Favourite};
use storyforge_fs::platform;
use storyforge_fs::quit_state::{Finish, QuitState};
use storyforge_fs::recent;
use storyforge_fs::watch::{Batcher, SleepDetector};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{Emitter, Manager, State, Theme};

struct AppState {
    notebooks: Mutex<Notebooks<Watching>>,
    /// A folder just chosen. It opens, in place of another or beside it, only when the window says it has saved and closed everything in
    /// the one it replaces (`use_folder`), so a late save can never land in the wrong folder.
    chosen: Mutex<Option<Arc<Folder>>>,
    machine: MachineStore,
    quit: QuitState,
}

/// The machine settings that are documentForge's own: the favourites (stored under the name they had first), and the ones that were open last.
const OWN_SETTINGS: &[&str] = &["pinned", "open"];

/// A running watcher: dropping it ends it.
struct Watching {
    stop: Arc<AtomicBool>,
    _watcher: notify::RecommendedWatcher,
}

impl Drop for Watching {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
    }
}

impl AppState {
    fn folder(&self, notebook: u32) -> FsResult<Arc<Folder>> {
        self.notebooks.lock().unwrap().get(notebook)
    }

    fn setting(&self, name: &str) -> Option<String> {
        self.machine.get(name).ok().flatten()
    }

    fn recent(&self) -> Vec<String> {
        recent::parse(self.setting("recent").as_deref())
    }

    fn favourites(&self) -> Vec<Favourite> {
        favourites::parse(self.setting("pinned").as_deref())
    }

    /// Keeps the folder as the one chosen, if it may open in place of `replace`, or beside the others.
    fn choose(&self, root: &Path, replace: Option<u32>) -> FsResult<Value> {
        let folder = Folder::open(root)?;
        self.notebooks.lock().unwrap().check(folder.root(), replace)?;
        let info = describe(&folder);
        *self.chosen.lock().unwrap() = Some(Arc::new(folder));
        Ok(info)
    }

    /// The favourites for the window: `place` is for display, and `notebook` is the id of the one that is open there.
    fn show_favourites(&self, list: &[Favourite]) -> Value {
        let books = self.notebooks.lock().unwrap();
        json!(list
            .iter()
            .map(|p| json!({
                "name": p.shown(),
                "folder": recent::folder_name(&p.root),
                "place": place(&p.root),
                "notebook": books.iter().find(|n| n.folder.root().to_string_lossy() == p.root).map(|n| n.id),
            }))
            .collect::<Vec<_>>())
    }

    fn set_favourites(&self, list: Option<Vec<Favourite>>) -> FsResult<Value> {
        let list = list.ok_or_else(|| FsError::new("UNKNOWN", "there is no such favourite", None))?;
        self.machine.set("pinned", &favourites::to_text(&list))?;
        Ok(self.show_favourites(&list))
    }
}

/// Where a folder is, as the window shows it: the user's own home folder as `~`.
fn place(root: &str) -> String {
    recent::display_path(root, std::env::var(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).ok().as_deref())
}

/// What the window shows of a folder. `root` is for display and for remembering how the window was arranged; it is never sent back.
fn describe(folder: &Folder) -> Value {
    let root = folder.root().to_string_lossy();
    json!({ "root": root, "name": recent::folder_name(&root), "place": place(&root) })
}

/// The native folder picker. Nothing changes until `use_folder`. `None`: cancelled. `replace` is the notebook it is to take the place of.
#[tauri::command]
async fn pick_folder(state: State<'_, AppState>, replace: Option<u32>) -> Result<Option<Value>, FsError> {
    let Some(handle) = rfd::AsyncFileDialog::new().set_title("Open a folder of markdown files").pick_folder().await else { return Ok(None) };
    state.choose(handle.path(), replace).map(Some)
}

/// Chooses the `index`th folder of the recent list. `None`: there is no such entry.
#[tauri::command]
async fn pick_recent(state: State<'_, AppState>, index: usize, replace: Option<u32>) -> Result<Option<Value>, FsError> {
    state.recent().get(index).map(|root| state.choose(Path::new(root), replace)).transpose()
}

/// Chooses the `index`th favourite. `None`: there is no such entry.
#[tauri::command]
async fn pick_favourite(state: State<'_, AppState>, index: usize, replace: Option<u32>) -> Result<Option<Value>, FsError> {
    state.favourites().get(index).map(|p| state.choose(Path::new(&p.root), replace)).transpose()
}

/// Opens the folder just chosen, in place of `replace` (the window has saved and closed everything in it) or below the others.
#[tauri::command]
fn use_folder(app: tauri::AppHandle, state: State<'_, AppState>, replace: Option<u32>) -> Result<Value, FsError> {
    let folder = state.chosen.lock().unwrap().take().ok_or_else(|| FsError::new("UNKNOWN", "no folder was chosen", None))?;
    let info = open_notebook(&app, folder.clone(), replace)?;
    let _ = state.machine.set("recent", &recent::to_text(&recent::remember(state.recent(), &folder.root().to_string_lossy())));
    notebooks_changed(&app);
    Ok(info)
}

fn open_notebook(app: &tauri::AppHandle, folder: Arc<Folder>, replace: Option<u32>) -> FsResult<Value> {
    let mut info = describe(&folder);
    let mut books = app.state::<AppState>().inner().notebooks.lock().unwrap();
    let id = books.open(folder.clone(), replace)?;
    let watcher = watch(app, folder.root(), id);
    info["notebook"] = json!(id);
    info["watching"] = json!(watcher.is_ok());
    match watcher {
        Ok(w) => books.hold(id, w),
        Err(e) => eprintln!("documentForge: could not watch the folder ({e})"),
    }
    Ok(info)
}

/// Draws the menu bar again: it lists the recent folders, and counts the open notebooks.
fn refresh_menu(app: &tauri::AppHandle) {
    if let Ok(menu) = build_menu(app) {
        let _ = app.set_menu(menu);
    }
}

/// Remembers which notebooks are open, for the next start, and names them in the menu bar and in the window's title (which Windows and the Dock show).
fn notebooks_changed(app: &tauri::AppHandle) {
    let state = app.state::<AppState>();
    let roots = state.notebooks.lock().unwrap().roots();
    let _ = state.machine.set("open", &recent::to_text(&roots));
    if let Some(w) = app.get_webview_window("main") {
        let names: Vec<_> = roots.iter().map(|r| recent::folder_name(r)).collect();
        let _ = w.set_title(&format!("{} - documentForge", names.join(", ")));
    }
    refresh_menu(app);
}

/// Opens the notebooks that were open last, in their order. One that can't be opened now (a disk that isn't connected, say) is named in
/// `failed`, and stays in the list for the next start unless the notebooks change first.
#[tauri::command]
async fn reopen_folders(app: tauri::AppHandle, state: State<'_, AppState>) -> Result<Value, FsError> {
    state.notebooks.lock().unwrap().clear();
    // Before there could be several, only the recent list said which was open.
    let roots = state.setting("open").map_or_else(|| state.recent().into_iter().take(1).collect(), |t| recent::parse(Some(&t)));
    let (mut opened, mut failed) = (Vec::new(), Vec::new());
    for root in &roots {
        match Folder::open(Path::new(root)).and_then(|f| open_notebook(&app, Arc::new(f), None)) {
            Ok(info) => opened.push(info),
            Err(_) => failed.push(recent::folder_name(root)),
        }
    }
    refresh_menu(&app);
    Ok(json!({ "opened": opened, "failed": failed }))
}

/// Closes a notebook: the window has saved and closed everything in it.
#[tauri::command]
fn close_folder(app: tauri::AppHandle, state: State<'_, AppState>, notebook: u32) {
    state.notebooks.lock().unwrap().close(notebook);
    notebooks_changed(&app);
}

#[tauri::command]
fn favourite_list(state: State<'_, AppState>) -> Value {
    state.show_favourites(&state.favourites())
}

/// Makes an open notebook a favourite.
#[tauri::command]
fn favourite_notebook(state: State<'_, AppState>, notebook: u32) -> Result<Value, FsError> {
    let folder = state.folder(notebook)?;
    state.set_favourites(Some(favourites::add(state.favourites(), &folder.root().to_string_lossy())))
}

/// Makes a folder from the native picker a favourite, without opening it. `None`: cancelled.
#[tauri::command]
async fn favourite_folder(state: State<'_, AppState>) -> Result<Option<Value>, FsError> {
    let Some(handle) = rfd::AsyncFileDialog::new().set_title("Add a folder of markdown files to your favourites").pick_folder().await else { return Ok(None) };
    let folder = Folder::open(handle.path())?;
    state.set_favourites(Some(favourites::add(state.favourites(), &folder.root().to_string_lossy()))).map(Some)
}

/// Takes the `index`th notebook off the favourites. The folder is not touched.
#[tauri::command]
fn unfavourite_notebook(state: State<'_, AppState>, index: usize) -> Result<Value, FsError> {
    state.set_favourites(favourites::remove(state.favourites(), index))
}

/// The name documentForge shows for the `index`th favourite. The folder is not renamed.
#[tauri::command]
fn rename_favourite(state: State<'_, AppState>, index: usize, name: String) -> Result<Value, FsError> {
    state.set_favourites(favourites::rename(state.favourites(), index, &name))
}

/// Watches a notebook's folder. Changes arrive in the window as `watch-batch` events: the notebook's id, folder-relative paths, and a
/// `rescan` flag when events may have been missed or the computer woke from sleep.
fn watch(app: &tauri::AppHandle, root: &Path, notebook: u32) -> notify::Result<Watching> {
    let (tx, rx) = mpsc::channel::<notify::Result<notify::Event>>();
    let mut watcher = notify::recommended_watcher(tx)?;
    watcher.watch(root, RecursiveMode::Recursive)?;
    let stop = Arc::new(AtomicBool::new(false));
    let (app, root, stopped) = (app.clone(), root.to_path_buf(), stop.clone());
    std::thread::spawn(move || {
        let mut batcher = Batcher::watching(is_watched);
        let mut sleep = SleepDetector::new(SystemTime::now(), Instant::now());
        while !stopped.load(Ordering::SeqCst) {
            match rx.recv_timeout(Duration::from_millis(100)) {
                Ok(Ok(event)) => {
                    let now = Instant::now();
                    if event.need_rescan() {
                        batcher.push_rescan(now);
                    }
                    // Our own reads are not changes (Linux reports them).
                    if !event.kind.is_access() {
                        for rel in event.paths.iter().filter_map(|p| p.strip_prefix(&root).ok()) {
                            batcher.push(&rel.to_string_lossy().replace('\\', "/"), now);
                        }
                    }
                }
                Ok(Err(_)) => batcher.push_rescan(Instant::now()),
                Err(mpsc::RecvTimeoutError::Timeout) => {}
                Err(mpsc::RecvTimeoutError::Disconnected) => break,
            }
            let now = Instant::now();
            if sleep.woke(SystemTime::now(), now) {
                batcher.push_rescan(now);
            }
            if let Some(batch) = batcher.poll(now) {
                let _ = app.emit("watch-batch", json!({ "notebook": notebook, "paths": batch.paths, "rescan": batch.rescan }));
            }
        }
    });
    Ok(Watching { stop, _watcher: watcher })
}

/// One Tauri command per operation on an open notebook, each a thin wrapper over the dispatch the tests' bridge runs.
macro_rules! folder_commands {
    ($($name:ident),* $(,)?) => {
        $(
            #[tauri::command]
            async fn $name(state: State<'_, AppState>, notebook: u32, args: Value) -> Result<Value, FsError> {
                let folder = state.folder(notebook)?;
                tauri::async_runtime::spawn_blocking(move || dispatch_folder(&folder, stringify!($name), &args))
                    .await
                    .map_err(|e| FsError::new("UNKNOWN", e.to_string(), None))?
            }
        )*
    };
}
folder_commands!(list_documents, read_document, read_image, save_document, create_recovery, new_document, new_folder);

/// Shows a file of a notebook in Finder or Explorer. Nothing is opened, launched or written.
#[tauri::command]
fn reveal_document(state: State<'_, AppState>, notebook: u32, path: String) -> Result<(), FsError> {
    let abs = state.folder(notebook)?.reveal_target(&path)?;
    platform::reveal(&abs).map(|_| ()).map_err(|e| FsError::from_io(&e, &path))
}

/// A web page or an email address the author asked for with a click on its link, in their own browser or mail app.
#[tauri::command]
fn open_web_link(url: String) -> Result<(), FsError> {
    platform::open_web_address(&url).map_err(|e| FsError::from_io(&e, &url))
}

/// How the window, or a notebook in it, was arranged. `key` is a SHA-256 (of a notebook's path, say); the store refuses any other name, so the
/// window can't reach the recent list, the favourites or anything else through this.
#[tauri::command]
fn view_get(state: State<'_, AppState>, key: String) -> Result<Option<String>, FsError> {
    state.machine.get(&format!("project-ui/{key}"))
}

#[tauri::command]
fn view_set(state: State<'_, AppState>, key: String, text: String) -> Result<(), FsError> {
    state.machine.set(&format!("project-ui/{key}"), &text)
}

/// The window has saved everything: the app may close now.
#[tauri::command]
fn quit_ready(app: tauri::AppHandle) {
    finish_quit(&app);
}

static APP: OnceLock<tauri::AppHandle> = OnceLock::new();

/// Closing is stopped and the window is asked to save first. If it has not answered after this long, it is hung, and the app closes.
const CLOSE_WATCHDOG: Duration = Duration::from_secs(15);

fn request_close(app: &tauri::AppHandle) {
    app.state::<AppState>().quit.request_close(|| start_close(app));
}

fn start_close(app: &tauri::AppHandle) {
    save_window_state(app);
    let _ = app.emit("close-requested", ());
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(CLOSE_WATCHDOG);
        if !app.state::<AppState>().quit.is_done() {
            eprintln!("documentForge: the window did not answer; quitting anyway");
            finish_quit(&app);
        }
    });
}

/// The one way out. If macOS is waiting on a "later" termination, the reply ends the app; otherwise the app exits itself.
fn finish_quit(app: &tauri::AppHandle) {
    match app.state::<AppState>().quit.finish() {
        Finish::Skip => {}
        Finish::Reply => {
            let _ = app.run_on_main_thread(|| platform::reply_to_terminate(true));
        }
        Finish::Exit => app.exit(0),
    }
}

/// The Dock's Quit, Log Out and Shut Down on the Mac.
fn on_terminate() -> platform::Terminate {
    let Some(app) = APP.get() else { return platform::Terminate::Now };
    if app.state::<AppState>().quit.terminate_request(|| start_close(app)) {
        platform::Terminate::Now
    } else {
        platform::Terminate::Later
    }
}

/// Makes the system's own ways of quitting save first too (docs/quit-paths.md).
fn install_quit_routes(app: &tauri::AppHandle) {
    let _ = APP.set(app.clone());
    if let Err(e) = platform::install_terminate_hook(on_terminate) {
        eprintln!("documentForge: could not hook the system quit ({e}); the Dock's Quit will not save first");
    }
    #[cfg(windows)]
    if let Err(e) = platform::install_end_session_hook(
        || {
            if let Some(app) = APP.get() {
                let handle = app.clone();
                let _ = app.run_on_main_thread(move || request_close(&handle));
            }
        },
        || APP.get().map_or(true, |app| app.state::<AppState>().quit.is_done()),
    ) {
        eprintln!("documentForge: could not hook Windows shutdown ({e}); a shutdown will not save first");
    }
    if let Err(e) = platform::install_quit_signals() {
        eprintln!("documentForge: could not hook the quit signals ({e})");
        return;
    }
    let app = app.clone();
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_millis(100));
        if platform::take_quit_signal() {
            let handle = app.clone();
            let _ = app.run_on_main_thread(move || request_close(&handle));
        }
    });
}

fn save_window_state(app: &tauri::AppHandle) {
    let Some(w) = app.get_webview_window("main") else { return };
    if w.is_minimized().unwrap_or(false) || w.is_fullscreen().unwrap_or(false) {
        return;
    }
    if let (Ok(size), Ok(pos)) = (w.inner_size(), w.outer_position()) {
        let state = json!({ "width": size.width, "height": size.height, "x": pos.x, "y": pos.y });
        let _ = app.state::<AppState>().machine.set("window", &state.to_string());
    }
}

/// The window's last size and place, if that place is on a screen that is still there.
fn restore_window_state(app: &tauri::AppHandle) {
    let Some(w) = app.get_webview_window("main") else { return };
    let Some(text) = app.state::<AppState>().machine.get("window").ok().flatten() else { return };
    let Ok(v) = serde_json::from_str::<Value>(&text) else { return };
    let get = |k: &str| v.get(k).and_then(Value::as_i64);
    let (Some(width), Some(height), Some(x), Some(y)) = (get("width"), get("height"), get("x"), get("y")) else { return };
    let on_screen = w.available_monitors().unwrap_or_default().iter().any(|m| {
        let (at, size) = (m.position(), m.size());
        x >= at.x as i64 - 50 && x < at.x as i64 + size.width as i64 - 100 && y >= at.y as i64 - 50 && y < at.y as i64 + size.height as i64 - 100
    });
    if on_screen && width >= 400 && height >= 300 {
        let _ = w.set_size(tauri::PhysicalSize::new(width as u32, height as u32));
        let _ = w.set_position(tauri::PhysicalPosition::new(x as i32, y as i32));
    }
}

/// What the next notebook opened beside the others is called, as the window says it (`ORDINALS` in src/ui/app.ts).
fn open_another(app: &tauri::AppHandle) -> String {
    const ORDINALS: [&str; 9] = ["Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth"];
    let open = app.state::<AppState>().notebooks.lock().unwrap().roots().len();
    format!("Open {} Notebook…", ORDINALS.get(open.max(1) - 1).unwrap_or(&"Another"))
}

/// The menu bar. Everything but Quit is sent to the window as a `menu` event. Quit, Undo and Redo are our own items: the system's
/// Quit would not save first, and its Undo and Redo act on the web view's history, which the editor does not use.
fn build_menu(app: &tauri::AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let mac = cfg!(target_os = "macos");
    let item = |id: &str, label: &str, keys: Option<&str>| MenuItem::with_id(app, id, label, true, keys);
    let line = || PredefinedMenuItem::separator(app);
    let quit = item("quit", if mac { "Quit documentForge" } else { "Exit" }, mac.then_some("CmdOrCtrl+Q"))?;

    let recents = app.state::<AppState>().recent();
    let recent_menu = Submenu::new(app, "Open Recent", !recents.is_empty())?;
    for (i, root) in recents.iter().enumerate() {
        recent_menu.append(&item(&format!("recent:{i}"), &recent::folder_name(root), None)?)?;
    }
    let file = Submenu::with_items(app, "File", true, &[&item("open-folder", "Open Notebook…", Some("CmdOrCtrl+O"))?, &item("open-another", &open_another(app), Some("Shift+CmdOrCtrl+O"))?, &recent_menu])?;
    // On Windows the editor's own keys do undo and redo, so the items carry none and one keystroke can't do both.
    let edit = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &item("undo", "Undo", mac.then_some("CmdOrCtrl+Z"))?,
            &item("redo", "Redo", mac.then_some("Shift+CmdOrCtrl+Z"))?,
            &line()?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
            &line()?,
            &item("find", "Find…", Some("CmdOrCtrl+F"))?,
            &item("replace", "Find and Replace…", Some("Alt+CmdOrCtrl+F"))?,
        ],
    )?;
    let window = Submenu::with_items(app, "Window", true, &[&PredefinedMenuItem::minimize(app, None)?, &PredefinedMenuItem::maximize(app, None)?])?;
    let guide = item("formatting-guide", "Formatting Guide", None)?;
    if mac {
        let own = Submenu::with_items(
            app,
            "documentForge",
            true,
            &[
                &PredefinedMenuItem::about(app, None, None)?,
                &line()?,
                &PredefinedMenuItem::services(app, None)?,
                &line()?,
                &PredefinedMenuItem::hide(app, None)?,
                &PredefinedMenuItem::hide_others(app, None)?,
                &PredefinedMenuItem::show_all(app, None)?,
                &line()?,
                &quit,
            ],
        )?;
        window.append(&PredefinedMenuItem::close_window(app, None)?)?;
        let help = Submenu::with_items(app, "Help", true, &[&guide])?;
        Menu::with_items(app, &[&own, &file, &edit, &window, &help])
    } else {
        file.append_items(&[&line()?, &quit])?;
        let help = Submenu::with_items(app, "Help", true, &[&guide, &line()?, &PredefinedMenuItem::about(app, None, None)?])?;
        Menu::with_items(app, &[&file, &edit, &window, &help])
    }
}

pub fn run() {
    // Before any window exists: the Mac's own text substitutions are off in the editor. The editor itself turns the spelling and grammar marks off.
    if let Err(e) = platform::register_editor_text_defaults() {
        eprintln!("documentForge: could not set the editor's text defaults ({e})");
    }
    tauri::Builder::default()
        // A second launch focuses the first: two copies would be two writers on one folder.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .setup(|app| {
            let data_dir = if cfg!(windows) { app.path().app_local_data_dir()? } else { app.path().app_data_dir()? };
            app.manage(AppState { notebooks: Mutex::default(), chosen: Mutex::new(None), machine: MachineStore::with_names(&data_dir, OWN_SETTINGS), quit: QuitState::default() });
            restore_window_state(app.handle());
            install_quit_routes(app.handle());
            app.set_menu(build_menu(app.handle())?)?;
            if let Some(w) = app.get_webview_window("main") {
                w.set_theme(Some(Theme::Dark))?;
            }
            app.on_menu_event(|app, event| match event.id().0.as_str() {
                "quit" => request_close(app),
                id => {
                    let _ = app.emit("menu", id);
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            pick_folder, pick_recent, pick_favourite, use_folder, reopen_folders, close_folder, favourite_list, favourite_notebook, favourite_folder, unfavourite_notebook, rename_favourite,
            list_documents, read_document, read_image, save_document, create_recovery, new_document, new_folder, reveal_document, open_web_link, view_get, view_set, quit_ready
        ])
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let app = window.app_handle();
                if !app.state::<AppState>().quit.is_ok() {
                    api.prevent_close();
                    request_close(app);
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building documentForge")
        .run(|app, event| {
            if let tauri::RunEvent::ExitRequested { api, code, .. } = event {
                if code.is_none() && !app.state::<AppState>().quit.is_ok() {
                    api.prevent_exit();
                    request_close(app);
                }
            }
        });
}

//! Asking the checking helper (`storyforge-checker`, docs/checker.md): the program is started when it is first needed, kept while the app runs, and
//! ends by itself when the app goes (its stdin closes). It is given text and answers with places in it; it never sees a path, and neither side
//! touches a file. No Tauri dependency, so it is tested here, and documentForge can use the same code.
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{mpsc, Mutex};
use std::time::Duration;

use serde_json::{json, Value};

use crate::error::{FsError, FsResult};

/// The request and answer shapes this app understands (`storyforge_checker::PROTOCOL`).
pub const PROTOCOL: u64 = 1;
/// A chapter takes well under a second. Past this the helper is stuck: it is ended, and a fresh one is started for the next request.
const PATIENCE: Duration = Duration::from_secs(20);

struct Running {
    child: Child,
    stdin: Option<ChildStdin>,
    answers: mpsc::Receiver<String>,
}

impl Drop for Running {
    fn drop(&mut self) {
        self.stdin.take();
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

pub struct CheckerClient {
    program: PathBuf,
    patience: Duration,
    running: Mutex<Option<Running>>,
}

fn unavailable(why: impl std::fmt::Display) -> FsError {
    FsError::new("CHECKER", format!("the checking helper isn't available ({why})"), None)
}

/// The helper's file name on this system.
pub fn program_name() -> String {
    format!("storyforge-checker{}", std::env::consts::EXE_SUFFIX)
}

impl CheckerClient {
    pub fn new(program: &Path) -> Self {
        Self { program: program.to_path_buf(), patience: PATIENCE, running: Mutex::new(None) }
    }

    pub fn with_patience(mut self, patience: Duration) -> Self {
        self.patience = patience;
        self
    }

    /// The helper that sits beside the program now running: where the bundler puts it in the app, and where cargo puts it in development.
    pub fn beside_this_program() -> Self {
        let folder = std::env::current_exe().ok().and_then(|p| p.parent().map(Path::to_path_buf)).unwrap_or_default();
        Self::new(&folder.join(program_name()))
    }

    fn start(&self) -> FsResult<Running> {
        let mut command = Command::new(&self.program);
        command.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        let mut child = command.spawn().map_err(unavailable)?;
        let stdin = child.stdin.take();
        let stdout = child.stdout.take().ok_or_else(|| unavailable("no output"))?;
        let (tx, answers) = mpsc::channel();
        std::thread::spawn(move || {
            for line in BufReader::new(stdout).lines() {
                let Ok(line) = line else { break };
                if tx.send(line).is_err() {
                    break;
                }
            }
        });
        let mut running = Running { child, stdin, answers };
        let hello = self.ask(&mut running, &json!({ "op": "hello" }))?;
        match hello["protocol"].as_u64() {
            Some(PROTOCOL) => Ok(running),
            other => Err(unavailable(format!("it speaks version {other:?}, this app version {PROTOCOL}"))),
        }
    }

    fn ask(&self, running: &mut Running, request: &Value) -> FsResult<Value> {
        let stdin = running.stdin.as_mut().ok_or_else(|| unavailable("closed"))?;
        writeln!(stdin, "{request}").and_then(|_| stdin.flush()).map_err(unavailable)?;
        let line = running.answers.recv_timeout(self.patience).map_err(unavailable)?;
        let mut answer: Value = serde_json::from_str(&line).map_err(unavailable)?;
        match answer.get("err") {
            Some(e) => Err(unavailable(e)),
            None => Ok(answer["ok"].take()),
        }
    }

    /// Checks a text. One request at a time; a helper that fails is ended, and the next request starts another.
    pub fn check(&self, text: &str, words: &[String]) -> FsResult<Value> {
        let mut slot = self.running.lock().unwrap_or_else(|e| e.into_inner());
        let mut running = match slot.take() {
            Some(r) => r,
            None => self.start()?,
        };
        let answer = self.ask(&mut running, &json!({ "op": "check", "text": text, "words": words }))?;
        *slot = Some(running);
        Ok(answer)
    }

    /// Ends the helper if it is running.
    pub fn stop(&self) {
        if let Ok(mut slot) = self.running.try_lock() {
            slot.take();
        }
    }
}

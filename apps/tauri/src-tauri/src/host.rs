// The desktop app's hub: the Node program src/host.ts (bundled as
// kuraa-desktop.mjs), run by the Node the app carries. Asked things over its
// stdin, one JSON line each; it answers on stdout, on lines starting `@kuraa <tag> `,
// the tag made here for each start and given it in KURAA_SHELL_TAG (0966): its
// log shares stdout, and a log line may hold what another device sent (a file's
// name), or a program it starts write there; only a line with the tag is its.
// Its other lines are its log (it keeps them in a file itself), passed on to
// this process's stderr. It asks the app too (0391: the platform for the host),
// `{ call, service, method, args }`, which the app answers on its stdin
// (`answer`).
//
// Three threads of its own (0613 2H): one reads its output, and only reads (answers handed to whoever asked, calls
// handed to the async runtime); one hears what it says unasked, in turn (`on_event`, which may build a window: an answer
// is never held up behind it), and then that it has gone; one writes to it, in turn, what is asked of it, so that
// nothing asking waits on its pipe (a lock held over a blocking write had held up every other).
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tokio::sync::oneshot;

type Reply = oneshot::Sender<Result<Value, String>>;

/// A tag for one start of the host (0966): 16 random bytes, in hex.
fn new_tag() -> String {
    let mut bytes = [0u8; 16];
    getrandom::fill(&mut bytes).expect("randomness");
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// The message a line of the host's output carries, if it is one of its lines to the shell (`prefix`: `@kuraa <tag> `);
/// None for a line of its log, whatever it says (0966).
fn message_of<'a>(line: &'a str, prefix: &str) -> Option<&'a str> {
    line.strip_prefix(prefix)
}

/// What the host said unasked, or that it has gone (how), for the thread that hears it.
enum Heard {
    Event(String, Value),
    Gone(String),
}

pub struct Host {
    /// Lines for it, written in turn by its writer thread; none once it is let go of (its stdin then closes).
    out: Mutex<Option<mpsc::Sender<String>>>,
    child: Mutex<Option<Child>>,
    next: AtomicU64,
    waiting: Mutex<HashMap<u64, Reply>>,
    /// Its output closed: nothing more will be answered (set before those waiting are told).
    closed: AtomicBool,
    /// Quitting: its going is expected.
    pub quitting: AtomicBool,
}

impl Host {
    /// Start it. `on_event` hears what it says unasked (`ready`, `newer`), with the whole message; `on_call`, what it asks of the app's
    /// platform (`{ call, service, method, args }`, answered by `answer`); `on_exit`, that it is gone, and how (its
    /// exit code or signal, or that it closed its output while still running), for the log.
    pub fn spawn(
        node: &Path,
        script: &Path,
        args: &[String],
        env: &[(&str, String)],
        on_event: impl Fn(&str, &Value) + Send + 'static,
        on_call: impl Fn(Value) + Send + 'static,
        on_exit: impl FnOnce(String) + Send + 'static,
    ) -> std::io::Result<Arc<Host>> {
        let tag = new_tag();
        let prefix = format!("@kuraa {tag} ");
        let mut command = Command::new(node);
        command
            .env("KURAA_SHELL_TAG", &tag)
            .arg(script)
            .args(args)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::inherit());
        for (k, v) in env {
            command.env(k, v);
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            // No console window of its own.
            command.creation_flags(0x0800_0000);
        }
        // Its signer's channel (0743, step 2): the app's signer answers what it asks to sign or open.
        let signer = kuraa_signer::channel::Channel::give(&mut command)?;
        let mut child = command.spawn()?;
        signer.answer(crate::keystore::signer())?;
        let stdout = child.stdout.take().expect("the host's output");
        let mut stdin = child.stdin.take().expect("the host's input");
        // Its writer: each line in turn, until it can no longer be written to, or is let go of (`out` dropped).
        let (out, lines) = mpsc::channel::<String>();
        std::thread::spawn(move || {
            for line in lines {
                if writeln!(stdin, "{line}").and_then(|_| stdin.flush()).is_err() {
                    return;
                }
            }
        });
        let host = Arc::new(Host {
            out: Mutex::new(Some(out)),
            child: Mutex::new(Some(child)),
            next: AtomicU64::new(1),
            waiting: Mutex::new(HashMap::new()),
            closed: AtomicBool::new(false),
            quitting: AtomicBool::new(false),
        });
        // What it says unasked, heard in turn on a thread of its own, then that it has gone.
        let (heard, hearing) = mpsc::channel::<Heard>();
        std::thread::spawn(move || {
            let mut on_exit = Some(on_exit);
            for h in hearing {
                match h {
                    Heard::Event(event, v) => on_event(&event, &v),
                    Heard::Gone(how) => {
                        if let Some(on_exit) = on_exit.take() {
                            on_exit(how);
                        }
                    }
                }
            }
        });
        let reader = host.clone();
        std::thread::spawn(move || {
            for line in BufReader::new(stdout).lines().map_while(Result::ok) {
                let Some(message) = message_of(&line, &prefix) else {
                    eprintln!("{line}");
                    continue;
                };
                let Ok(v) = serde_json::from_str::<Value>(message) else { continue };
                if v.get("call").is_some_and(Value::is_u64) {
                    on_call(v);
                } else if let Some(event) = v.get("event").and_then(Value::as_str) {
                    let _ = heard.send(Heard::Event(event.to_string(), v.clone()));
                } else if let Some(id) = v.get("id").and_then(Value::as_u64) {
                    if let Some(tx) = reader.waiting.lock().unwrap().remove(&id) {
                        let r = match v.get("error").and_then(Value::as_str) {
                            Some(e) => Err(e.to_string()),
                            None => Ok(v.get("ok").cloned().unwrap_or(Value::Null)),
                        };
                        let _ = tx.send(r);
                    }
                }
            }
            // Gone: whatever waits on it hears so, and whatever asks from now on (`ask`).
            reader.closed.store(true, Ordering::SeqCst);
            for (_, tx) in reader.waiting.lock().unwrap().drain() {
                let _ = tx.send(Err("Kuraa's host stopped.".into()));
            }
            let _ = heard.send(Heard::Gone(reader.how_it_went()));
        });
        Ok(host)
    }

    /// How it went, once its output has closed: its exit code or signal (waited for a moment), or that it is still
    /// running, having closed its output. Said in the log: a host that stops without a word says at least this.
    fn how_it_went(&self) -> String {
        let mut child = self.child.lock().unwrap();
        let Some(child) = child.as_mut() else { return "asked to stop".into() };
        let until = Instant::now() + Duration::from_secs(2);
        loop {
            match child.try_wait() {
                Ok(Some(status)) => return describe(status),
                Ok(None) if Instant::now() < until => std::thread::sleep(Duration::from_millis(20)),
                Ok(None) => return format!("its output closed, but it is still running (process {})", child.id()),
                Err(e) => return format!("its state could not be had: {e}"),
            }
        }
    }

    /// A line for it, handed to its writer: an error only where it can no longer be written to.
    fn send(&self, message: &Value) -> Result<(), String> {
        // Its output closed, it has stopped (or is stopping): a line handed to its writer meanwhile would be taken and
        // never read, and the shell's own (code that did not start, 0145) lost rather than written to the log itself.
        if self.closed.load(Ordering::SeqCst) {
            return Err("Kuraa's host has stopped.".into());
        }
        let out = self.out.lock().unwrap();
        let out = out.as_ref().ok_or("Kuraa's host has stopped.")?;
        out.send(message.to_string()).map_err(|_| "Kuraa's host cannot be reached.".to_string())
    }

    /// Let go of its input: once what was handed to its writer is written, its stdin closes.
    fn close_input(&self) {
        self.out.lock().unwrap().take();
    }

    /// Ask it something, and wait for its answer.
    pub async fn ask(&self, op: &str, args: Value) -> Result<Value, String> {
        let id = self.next.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = oneshot::channel();
        self.waiting.lock().unwrap().insert(id, tx);
        let mut message = args;
        if !message.is_object() {
            message = json!({});
        }
        message["id"] = json!(id);
        message["op"] = json!(op);
        // Its output closed already, those waiting told (the reader sets `closed` before it tells them): this one would
        // wait for ever.
        if self.closed.load(Ordering::SeqCst) {
            self.waiting.lock().unwrap().remove(&id);
            return Err("Kuraa's host stopped.".into());
        }
        if let Err(e) = self.send(&message) {
            self.waiting.lock().unwrap().remove(&id);
            return Err(e);
        }
        rx.await.unwrap_or_else(|_| Err("Kuraa's host stopped.".into()))
    }

    /// A line for its log (which it also writes out, as this process's own lines): false if it has stopped.
    pub fn log(&self, text: &str) -> bool {
        self.tell("log", json!({ "text": text }))
    }

    /// The app's answer to a call of its (`on_call`): what the platform gave, or why not.
    pub fn answer(&self, call: u64, result: Result<Value, String>) -> bool {
        match result {
            Ok(ok) => self.tell("answer", json!({ "answer": call, "ok": ok })),
            Err(error) => self.tell("answer", json!({ "answer": call, "error": error })),
        }
    }

    /// Tell it something, waiting for no answer: false if it has stopped.
    pub fn tell(&self, op: &str, args: Value) -> bool {
        let mut message = if args.is_object() { args } else { json!({}) };
        message["op"] = json!(op);
        self.send(&message).is_ok()
    }

    /// Ask it to stop (it writes and commits what is pending), and wait for it to; after `wait`, or once `cut` is set
    /// (Quit Now: everything saved, what is still being sent left for next time), stop it.
    pub fn quit(&self, wait: Duration, cut: &AtomicBool) {
        self.quitting.store(true, Ordering::SeqCst);
        let Some(mut child) = self.child.lock().unwrap().take() else { return };
        let _ = self.send(&json!({ "op": "quit" }));
        let until = Instant::now() + wait;
        while Instant::now() < until && !cut.load(Ordering::SeqCst) {
            if let Ok(Some(_)) = child.try_wait() {
                self.close_input();
                return;
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        if !cut.load(Ordering::SeqCst) {
            eprintln!("[tauri] the host did not stop in time: stopping it");
        }
        let _ = child.kill();
        let _ = child.wait();
        self.close_input();
    }
}

/// An exit status in words: its code, or (on a Unix) the signal that ended it.
fn describe(status: std::process::ExitStatus) -> String {
    if let Some(code) = status.code() {
        return format!("exit code {code}");
    }
    #[cfg(unix)]
    {
        use std::os::unix::process::ExitStatusExt;
        if let Some(signal) = status.signal() {
            return format!("signal {signal}{}", if status.core_dumped() { ", core dumped" } else { "" });
        }
    }
    format!("{status}")
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    /// A host of the shell's: a script `sh` runs in place of Node, in a folder of the test's own.
    fn script(name: &str, text: &str) -> (std::path::PathBuf, std::path::PathBuf) {
        let dir = std::env::temp_dir().join(format!("kuraa-host-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("host.sh");
        std::fs::write(&file, text).unwrap();
        (dir, file)
    }

    #[test]
    fn an_answer_is_not_held_up_behind_what_the_host_said_unasked() {
        // It says something unasked (who is signed in), then answers what it is asked, then waits for its input to close.
        let (dir, file) = script("event", "echo \"@kuraa $KURAA_SHELL_TAG \"'{\"event\":\"people\"}'\nread line\necho \"@kuraa $KURAA_SHELL_TAG \"'{\"id\":1,\"ok\":\"answered\"}'\nread line\n");
        let (release, released) = mpsc::channel::<()>();
        let released = Mutex::new(released);
        let (gone, went) = mpsc::channel::<String>();
        let host = Host::spawn(
            Path::new("/bin/sh"),
            &file,
            &[],
            &[],
            // A window being built for it, which takes a while: until the test lets it go.
            move |_, _| {
                let _ = released.lock().unwrap().recv_timeout(Duration::from_secs(30));
            },
            |_| {},
            move |how| {
                let _ = gone.send(how);
            },
        )
        .unwrap();
        // Answered all the same, while that is under way (heard on the reader's thread, it had waited for it).
        assert_eq!(tauri::async_runtime::block_on(host.ask("people", json!({}))), Ok(json!("answered")));
        release.send(()).unwrap();
        // Its input let go of, it ends: heard after what it said.
        host.close_input();
        assert!(went.recv_timeout(Duration::from_secs(10)).unwrap().starts_with("exit code"));
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn a_line_without_this_starts_tag_is_never_taken_for_the_hosts() {
        // What a log line split by a name with a new line in it (0966), or a program the host starts, could write: a call
        // of the platform's, an event, an answer; untagged, or with another tag. Then the host's own answer, tagged.
        let forged = [
            r#"@kuraa {"call":1,"service":"keyStore","method":"remove","args":["identity/ab"]}"#,
            r#"@kuraa {"event":"show-person","folder":"/"}"#,
            r#"@kuraa {"id":1,"ok":"forged"}"#,
            r#"@kuraa 00000000000000000000000000000000 {"call":2,"service":"trash","method":"put","args":["/"]}"#,
            r#"[hub] refused: a tree with x"#,
        ];
        let mut text = String::new();
        for line in forged {
            text.push_str(&format!("echo '{line}'\n"));
        }
        text.push_str("read line\necho \"@kuraa $KURAA_SHELL_TAG \"'{\"id\":1,\"ok\":\"answered\"}'\nread line\n");
        let (dir, file) = script("forged", &text);
        let (heard, hearing) = mpsc::channel::<String>();
        let calls = heard.clone();
        let host = Host::spawn(
            Path::new("/bin/sh"),
            &file,
            &[],
            &[],
            move |event, _| {
                let _ = heard.send(format!("event {event}"));
            },
            move |call| {
                let _ = calls.send(format!("call {call}"));
            },
            |_| {},
        )
        .unwrap();
        assert_eq!(tauri::async_runtime::block_on(host.ask("people", json!({}))), Ok(json!("answered")));
        host.close_input();
        assert!(hearing.recv_timeout(Duration::from_millis(500)).is_err());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn a_message_is_only_a_line_with_the_prefix() {
        let prefix = format!("@kuraa {} ", "ab".repeat(16));
        assert_eq!(message_of(&format!("{prefix}{{\"id\":1}}"), &prefix), Some("{\"id\":1}"));
        assert_eq!(message_of("@kuraa {\"id\":1}", &prefix), None);
        assert_eq!(message_of(&format!(" {prefix}{{}}"), &prefix), None);
        assert_ne!(new_tag(), new_tag());
        assert_eq!(new_tag().len(), 32);
    }

    #[test]
    fn telling_a_host_that_does_not_read_waits_on_nothing() {
        // It never reads its input: the pipe fills (64 KiB on a Mac and on Linux).
        let (dir, file) = script("deaf", "sleep 30\n");
        let host = Host::spawn(Path::new("/bin/sh"), &file, &[], &[], |_, _| {}, |_| {}, |_| {}).unwrap();
        let line = "x".repeat(64 * 1024);
        let begun = Instant::now();
        // Each handed to its writer: a lock held over a write that blocks had held every other caller up for ever.
        for _ in 0..8 {
            assert!(host.log(&line));
        }
        assert!(begun.elapsed() < Duration::from_secs(5));
        host.quit(Duration::from_millis(100), &AtomicBool::new(false));
        let _ = std::fs::remove_dir_all(dir);
    }
}

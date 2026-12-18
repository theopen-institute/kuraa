//! The app started again (to update, or with its own code after downloaded code failed: 0145; 0893).
//!
//! On a Mac, Tauri's restart opens a new copy (`open -n`) while this one still runs: the Dock gives that copy a tile of
//! its own, beside the one kept there, and it keeps it once this one has gone, so after every update Kuraa ran in a
//! second tile and its own showed it not running. Here a small helper, apart from the app, waits for this copy to have
//! gone and only then opens the app, which LaunchServices then starts as the one kept in the Dock. The app's own
//! variables (`KURAA_…`: the window as it was, its data's folder) go with it, as a launch by `open` takes none.
//! Elsewhere, and on a Mac when the app is not in a bundle (`cargo run`), Tauri's restart as before.

use tauri::AppHandle;

/// How long the helper waits for this copy to go before opening the app anyway, a new copy beside it (Tauri's way).
#[cfg(target_os = "macos")]
const WAIT_TENTHS: u32 = 600;

/// The helper: waits while the process `$1` runs (a tenth of a second at a time, `$2` times at most), then runs `open`
/// with what follows (the app's variables, the bundle, its arguments). The wait over with the app still running, a new
/// copy (`-n`), so a hung copy never leaves the person with none.
#[cfg(target_os = "macos")]
const HELPER: &str = r#"pid=$1; n=$2; shift 2
while kill -0 "$pid" 2>/dev/null && [ "$n" -gt 0 ]; do sleep 0.1; n=$((n - 1)); done
if kill -0 "$pid" 2>/dev/null; then exec /usr/bin/open -n "$@"; fi
exec /usr/bin/open "$@""#;

/// Start the app again: the helper started and the app asked to quit, the way it always does (the host stopped, the
/// update put in place, in `RunEvent::Exit`). Its callers have closed it down first (`stopped` set), so the quit is not
/// held. Returns at once: the app goes once its event loop has.
pub fn restart(app: &AppHandle) {
    #[cfg(target_os = "macos")]
    if let Some(bundle) = bundle() {
        match helper(&bundle).spawn() {
            Ok(_) => return app.exit(0),
            Err(e) => crate::shell::log(app, format!("[tauri] could not start the app again by its helper ({e}): as Tauri does")),
        }
    }
    app.restart();
}

/// The `.app` this copy runs from: its binary in `Contents/MacOS`.
#[cfg(target_os = "macos")]
fn bundle() -> Option<std::path::PathBuf> {
    let exe = std::env::current_exe().ok()?;
    let macos = exe.parent()?;
    let contents = macos.parent()?;
    let bundle = contents.parent()?;
    (macos.file_name()? == "MacOS" && contents.file_name()? == "Contents" && bundle.extension()? == "app").then(|| bundle.to_path_buf())
}

/// The helper's command: its own process group, nothing of the app's terminal, so it outlives the app.
#[cfg(target_os = "macos")]
fn helper(bundle: &std::path::Path) -> std::process::Command {
    use std::os::unix::process::CommandExt;
    use std::process::{Command, Stdio};
    let mut c = Command::new("/bin/sh");
    c.arg("-c").arg(HELPER).arg("kuraa-relaunch").arg(std::process::id().to_string()).arg(WAIT_TENTHS.to_string());
    c.args(open_args(std::env::vars_os(), bundle, std::env::args_os().skip(1)));
    c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).process_group(0);
    c
}

/// What `open` is given: each of the app's own variables (`--env NAME=value`), the bundle, then the app's arguments.
#[cfg(any(target_os = "macos", test))]
fn open_args(
    vars: impl IntoIterator<Item = (std::ffi::OsString, std::ffi::OsString)>,
    bundle: &std::path::Path,
    args: impl IntoIterator<Item = std::ffi::OsString>,
) -> Vec<std::ffi::OsString> {
    let mut out = Vec::new();
    for (name, value) in vars {
        if name.to_str().is_some_and(|n| n.starts_with("KURAA_")) {
            let mut pair = name;
            pair.push("=");
            pair.push(value);
            out.push("--env".into());
            out.push(pair);
        }
    }
    out.push(bundle.into());
    let args: Vec<_> = args.into_iter().collect();
    if !args.is_empty() {
        out.push("--args".into());
        out.extend(args);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::open_args;
    use std::ffi::OsString;
    use std::path::Path;

    fn os(v: &[&str]) -> Vec<OsString> {
        v.iter().map(OsString::from).collect()
    }

    #[test]
    fn the_apps_own_variables_and_its_arguments_go_with_it() {
        let vars = [("KURAA_WINDOW", "hidden"), ("PATH", "/usr/bin"), ("KURAA_USER_DATA", "/tmp/a b")].map(|(n, v)| (OsString::from(n), OsString::from(v)));
        assert_eq!(
            open_args(vars, Path::new("/Applications/Kuraa.app"), os(&["--background"])),
            os(&["--env", "KURAA_WINDOW=hidden", "--env", "KURAA_USER_DATA=/tmp/a b", "/Applications/Kuraa.app", "--args", "--background"])
        );
        assert_eq!(open_args([], Path::new("/A.app"), Vec::<OsString>::new()), os(&["/A.app"]));
    }
}

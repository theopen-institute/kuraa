// Bookmarks of folders (0698 step 3: the platform's `bookmarks`, the host's side): a workspace's folder found again
// after it was moved or renamed on its disk, as the Finder finds an alias's original (the system's bookmark data, kept
// by the host in its list as base64). On a Mac only: elsewhere the host asks the person where the folder went.
use serde_json::{Value, json};

/// Whether the app gives its host bookmarks: on a Mac.
pub fn offered() -> bool {
    cfg!(target_os = "macos")
}

/// A bookmark of the file or folder at this whole path, as base64.
#[cfg(target_os = "macos")]
fn make(path: &str) -> Result<String, String> {
    use base64::Engine;
    use objc2_foundation::{NSString, NSURL, NSURLBookmarkCreationOptions};
    let url = NSURL::fileURLWithPath(&NSString::from_str(path));
    let data = url
        .bookmarkDataWithOptions_includingResourceValuesForKeys_relativeToURL_error(NSURLBookmarkCreationOptions::empty(), None, None)
        .map_err(|e| e.localizedDescription().to_string())?;
    Ok(base64::engine::general_purpose::STANDARD.encode(data.to_vec()))
}

/// Where a bookmark's file or folder is now, and whether its bookmark is stale (to be made again); none where it is gone.
/// Never asks the person anything, nor mounts a disk.
#[cfg(target_os = "macos")]
fn resolve(bookmark: &str) -> Result<Value, String> {
    use base64::Engine;
    use objc2::runtime::Bool;
    use objc2_foundation::{NSData, NSURL, NSURLBookmarkResolutionOptions};
    let bytes = base64::engine::general_purpose::STANDARD.decode(bookmark).map_err(|e| e.to_string())?;
    let data = NSData::with_bytes(&bytes);
    let mut stale = Bool::NO;
    let options = NSURLBookmarkResolutionOptions::WithoutUI | NSURLBookmarkResolutionOptions::WithoutMounting;
    // SAFETY: `stale` lives through the call, which writes a BOOL to it.
    let url = unsafe { NSURL::URLByResolvingBookmarkData_options_relativeToURL_bookmarkDataIsStale_error(&data, options, None, &mut stale) };
    Ok(match url.ok().and_then(|u| u.path()) {
        Some(path) => json!({ "path": path.to_string(), "stale": stale.as_bool() }),
        None => Value::Null,
    })
}

#[cfg(not(target_os = "macos"))]
fn make(_path: &str) -> Result<String, String> {
    Err("Bookmarks are a Mac's.".into())
}

#[cfg(not(target_os = "macos"))]
fn resolve(_bookmark: &str) -> Result<Value, String> {
    Err("Bookmarks are a Mac's.".into())
}

/// The call, blocking (a bookmark of a folder on a slow disk): `make`, `resolve`.
fn answer(method: &str, args: &[Value]) -> Result<Value, String> {
    let arg = args.first().and_then(Value::as_str).unwrap_or_default();
    match method {
        "make" => {
            if arg.is_empty() || !std::path::Path::new(arg).is_absolute() {
                return Err("A bookmark is of a whole path.".into());
            }
            make(arg).map(Value::from)
        }
        "resolve" if !arg.is_empty() => resolve(arg),
        "resolve" => Err("No bookmark was given.".into()),
        _ => Err(format!("The app gives its host no bookmarks.{method}.")),
    }
}

/// The host's call, answered off the async threads.
pub async fn call(method: &str, args: Vec<Value>) -> Result<Value, String> {
    let method = method.to_string();
    tokio::task::spawn_blocking(move || answer(&method, &args)).await.map_err(|e| e.to_string())?
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;

    #[test]
    fn follows_a_folder_renamed() {
        let base = std::env::temp_dir().join(format!("kuraa-bookmark-{}", std::process::id()));
        let from = base.join("Novel");
        std::fs::create_dir_all(&from).unwrap();
        let made = answer("make", &[json!(from.to_str().unwrap())]).unwrap();
        let to = base.join("Novel, renamed");
        std::fs::rename(&from, &to).unwrap();
        let found = answer("resolve", &[made]).unwrap();
        let real = std::fs::canonicalize(&to).unwrap();
        assert_eq!(std::fs::canonicalize(found["path"].as_str().unwrap()).unwrap(), real);
        std::fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn only_a_whole_path() {
        assert!(answer("make", &[json!("relative/folder")]).is_err());
        assert!(answer("resolve", &[]).is_err());
        assert!(answer("forget", &[]).is_err());
    }
}

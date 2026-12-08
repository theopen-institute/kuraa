// The system's Trash (0544: the platform's `trash`, the host's side): a workspace's folder put there as it is deleted or
// taken off this computer with its folder, for the person to take back as they take back anything else: the Trash on a
// Mac, the Recycle Bin on Windows, the freedesktop trash on Linux (through the trash crate).
use std::path::Path;

use serde_json::{Value, json};

/// Whether the app gives its host the system's Trash: on every desktop it runs on.
pub fn offered() -> bool {
    true
}

/// The call, blocking (a large folder may take a while across volumes): `put`.
fn answer(method: &str, args: &[Value]) -> Result<Value, String> {
    match method {
        "put" => {
            let path = args.first().and_then(Value::as_str).unwrap_or_default();
            if path.is_empty() || !Path::new(path).is_absolute() {
                return Err("What goes to the Trash is given by its whole path.".into());
            }
            if !Path::new(path).exists() {
                return Err(format!("{path} is not there."));
            }
            trash::delete(path).map(|()| json!(null)).map_err(|e| e.to_string())
        }
        _ => Err(format!("The app gives its host no trash.{method}.")),
    }
}

/// The host's call, answered off the async threads.
pub async fn call(method: &str, args: Vec<Value>) -> Result<Value, String> {
    let method = method.to_string();
    tokio::task::spawn_blocking(move || answer(&method, &args)).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_whole_path_that_is_there() {
        assert!(answer("put", &[json!("")]).is_err());
        assert!(answer("put", &[json!("relative/folder")]).is_err());
        assert!(answer("put", &[json!("/no/such/folder/kuraa-0544")]).is_err());
        assert!(answer("empty", &[]).is_err());
    }
}

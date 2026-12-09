// The system's key store (0391, step 4: the platform's `keyStore`, the host's side): the person's credentials kept by
// the system rather than in files another program could read: the Keychain on a Mac, Credential Manager on Windows,
// the Secret Service on Linux (through the keyring crate), each secret by its name (`features.device-remarkable/pairing`) under the
// service `Kuraa`. On a Mac only from the app as it is bundled: the Keychain lets the app that made an item read it
// without asking, and a program built afresh (a development build) is another app each time. Where the store fails (no Secret
// Service running), the host keeps the credential in its file, as before. `pnpm dev`'s host reads the same items on a
// Mac (0575, scripts/dev-keychain.ts): keep SERVICE and the names as they are, or it no longer finds them.
//
// This device only (0454: the identity's key above all): on Windows each kept `Local`, on this machine, not
// `Enterprise`, which a domain's roaming profile carries to the person's other machines. The Mac's login Keychain and
// the Secret Service keep their items on the device.
use std::collections::HashMap;

use serde_json::{json, Value};

/// The service each secret is kept under.
const SERVICE: &str = "Kuraa";

/// Whether the app gives its host the system's key store.
pub fn offered() -> bool {
    if cfg!(target_os = "macos") && !crate::notifications::offered() {
        return false;
    }
    keyring::Entry::store_status().is_ok()
}

fn entry(name: &str) -> Result<keyring_core::Entry, String> {
    if name.is_empty() || name.len() > 1000 {
        return Err("A credential's name is between 1 and 1000 characters.".into());
    }
    // The store made the default (keyring's, as `offered` asked for it) before an entry is built in it.
    keyring::Entry::store_status().as_ref().map_err(|e| e.to_string())?;
    if cfg!(windows) {
        keyring_core::Entry::new_with_modifiers(SERVICE, name, &HashMap::from([("persistence", "Local")]))
    } else {
        keyring_core::Entry::new(SERVICE, name)
    }
    .map_err(|e| e.to_string())
}

/// The calls, each blocking (the store may ask the person): `get`, `set`, `remove`.
fn answer(method: &str, args: &[Value]) -> Result<Value, String> {
    let name = args.first().and_then(Value::as_str).unwrap_or_default();
    match method {
        "get" => match entry(name)?.get_password() {
            Ok(secret) => Ok(json!(secret)),
            Err(keyring::Error::NoEntry) => Ok(Value::Null),
            Err(e) => Err(e.to_string()),
        },
        "set" => {
            let secret = args.get(1).and_then(Value::as_str).ok_or("No secret was given.")?;
            entry(name)?.set_password(secret).map(|()| Value::Null).map_err(|e| e.to_string())
        }
        "remove" => match entry(name)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(Value::Null),
            Err(e) => Err(e.to_string()),
        },
        _ => Err(format!("The app gives its host no keyStore.{method}.")),
    }
}

/// The host's call, answered off the async threads.
pub async fn call(method: &str, args: Vec<Value>) -> Result<Value, String> {
    if !offered() {
        return Err("The app gives its host no keyStore.".into());
    }
    let method = method.to_string();
    tokio::task::spawn_blocking(move || answer(&method, &args)).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_name_is_bounded() {
        assert!(answer("get", &[json!("")]).is_err());
        assert!(answer("get", &[json!("x".repeat(1001))]).is_err());
        assert!(answer("forget", &[json!("voices/x")]).is_err());
        assert!(answer("set", &[json!("voices/x")]).is_err());
    }
}

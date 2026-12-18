// The system's key store (0391, step 4: the platform's `keyStore`, the host's side): the person's credentials kept by
// the system rather than in files another program could read: the Keychain on a Mac, Credential Manager on Windows,
// the Secret Service on Linux (through the keyring crate), each secret by its name (`features.device-remarkable/pairing`) under the
// service `Kuraa`. On a Mac only from the app as it is bundled: the Keychain lets the app that made an item read it
// without asking, and a program built afresh (a development build) is another app each time. Where the store fails (no Secret
// Service running), the host keeps the credential in its file, as before. `pnpm dev`'s host reads the same items on a
// Mac (0575, dev/scripts/dev-keychain.ts): keep SERVICE and the names as they are, or it no longer finds them.
//
// This device only (0454: the identity's key above all): on Windows each kept `Local`, on this machine, not
// `Enterprise`, which a domain's roaming profile carries to the person's other machines. The Mac's login Keychain and
// the Secret Service keep their items on the device.
//
// The identity's key (`identity/<public key>`, after a person's folder on a device several people use) is given only
// with the person's presence (0578: `unlock`, presence.rs), for an act they started, never by `get`: no call of the
// host's reads it without the system asking that it is them.
//
// The app's signer (0743, step 2: core/signer) holds this device's signing and box keys, and the identity's for an act
// you start: read into it from the store (`hold`, `unlockHold`) or made there (`make`), never given to the host, which
// asks the signer by their public halves over the channel it was started with (host.rs). `get` gives none of them.
use std::collections::HashMap;
use std::sync::{Arc, Mutex, OnceLock};

use kuraa_signer::{Kind, Signer};
use serde_json::{json, Value};

/// The app's signer: the keys the host asks it to use, held for as long as the app runs (the host started again, its
/// code updated, asks the same one).
pub fn signer() -> Arc<Mutex<Signer>> {
    static SIGNER: OnceLock<Arc<Mutex<Signer>>> = OnceLock::new();
    SIGNER.get_or_init(|| Arc::new(Mutex::new(Signer::new()))).clone()
}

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

/// Whether a name is an identity's key (0454): `identity/<public key>`, alone or after a person's folder.
fn is_identity(name: &str) -> bool {
    let mut parts = name.rsplit('/');
    let key = parts.next().unwrap_or_default();
    parts.next() == Some("identity") && (key.len() == 64 || key.len() == 66) && key.bytes().all(|b| b.is_ascii_hexdigit())
}

/// Whether a name is the identity's recovery key, waiting to be saved (0577: `recovery/<public key>`, alone or after a
/// person's folder): it can take the identity back from whoever holds it, so it is given as the identity's is, only by
/// `unlock`.
fn is_recovery(name: &str) -> bool {
    let mut parts = name.rsplit('/');
    let key = parts.next().unwrap_or_default();
    parts.next() == Some("recovery") && key.len() == 64 && key.bytes().all(|b| b.is_ascii_hexdigit())
}

/// Whether a name is one of this device's keys the signer holds (`signing/<public key>`, `box/<public key>`, or
/// `xwing/<its first 64 hex digits>`, 0755, alone or after a person's folder): given to the signer alone, never by `get`.
fn is_held(name: &str) -> Option<Kind> {
    let mut parts = name.rsplit('/');
    let key = parts.next().unwrap_or_default();
    if key.len() != 64 || !key.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    match parts.next() {
        Some("signing") => Some(Kind::Sign),
        Some("box") => Some(Kind::Box),
        Some("xwing") => Some(Kind::Xwing),
        _ => None,
    }
}

/// The key kept by this name read into the signer: whether it is `public`'s (held, then), or null where none is kept.
fn hold(name: &str, kind: Kind, public: &str) -> Result<Value, String> {
    let Value::String(secret) = read(name)? else { return Ok(Value::Null) };
    let secret = zeroize::Zeroizing::new(secret);
    let held = signer().lock().unwrap_or_else(|e| e.into_inner()).hold_kept(kind, &secret);
    Ok(json!(matches!(held, Ok(ref key) if key == public)))
}

/// The secret kept by this name, or null.
fn read(name: &str) -> Result<Value, String> {
    match entry(name)?.get_password() {
        Ok(secret) => Ok(json!(secret)),
        Err(keyring::Error::NoEntry) => Ok(Value::Null),
        Err(e) => Err(e.to_string()),
    }
}

/// The calls, each blocking (the store, or the presence check, may ask the person): `get`, `set`, `remove`, and `unlock`
/// (0578: the secret once the person says it is them, `{ declined: true }` where they do not).
fn answer(method: &str, args: &[Value]) -> Result<Value, String> {
    answer_with(method, args, crate::presence::ask)
}

fn answer_with(method: &str, args: &[Value], ask: impl Fn(&str) -> crate::presence::Presence) -> Result<Value, String> {
    let name = args.first().and_then(Value::as_str).unwrap_or_default();
    match method {
        "get" if is_identity(name) => Err("Your identity’s key is given only once you confirm it is you (keyStore.unlock).".into()),
        "get" if is_recovery(name) => Err("Your recovery key is given only once you confirm it is you (keyStore.unlock).".into()),
        "get" if is_held(name).is_some() => Err("This device’s keys are read only into the app’s signer (keyStore.hold).".into()),
        "get" => read(name),
        "hold" => {
            let kind = match (is_held(name), args.get(1).and_then(Value::as_str)) {
                (Some(Kind::Sign), Some("sign")) => Kind::Sign,
                (Some(Kind::Box), Some("box")) => Kind::Box,
                (Some(Kind::Xwing), Some("xwing")) => Kind::Xwing,
                _ => return Err("Only this device’s signing, box and X-Wing keys are held so.".into()),
            };
            hold(name, kind, args.get(2).and_then(Value::as_str).unwrap_or_default())
        }
        "make" => {
            let kind = match args.get(1).and_then(Value::as_str) {
                Some("sign") if name.ends_with("signing/") => Kind::Sign,
                Some("box") if name.ends_with("box/") => Kind::Box,
                Some("xwing") if name.ends_with("xwing/") => Kind::Xwing,
                _ => return Err("Only this device’s signing, box and X-Wing keys are made so.".into()),
            };
            let (public, kept) = signer().lock().unwrap_or_else(|e| e.into_inner()).make(kind);
            // An X-Wing key by its first 64 hex digits (0755): the whole is longer than some stores take a name.
            let named = format!("{name}{}", public.get(..64).unwrap_or(&public));
            if let Err(e) = entry(&named).and_then(|en| en.set_password(&kept).map_err(|e| e.to_string())) {
                signer().lock().unwrap_or_else(|e| e.into_inner()).forget(kind, &public);
                return Err(e);
            }
            Ok(json!(public))
        }
        "unlockHold" => {
            if !is_identity(name) {
                return Err("Only your identity’s key is held so.".into());
            }
            entry(name)?;
            // TRANSITION(0743, until 0.31): a host from before step 5 declares no act: the dialog says its words
            // The act it is read for (0743, step 5): the dialog worded from it, and the key, held, signing only what it
            // signs. A host from before declares none: its words, as before.
            let act = args.get(3).and_then(Value::as_str).map(kuraa_signer::Act::parse).transpose().map_err(|e| e.to_string())?;
            let reason = act.as_ref().map(kuraa_signer::Act::words).unwrap_or_else(|| args.get(1).and_then(Value::as_str).unwrap_or_default().to_string());
            let public = args.get(2).and_then(Value::as_str).unwrap_or_default();
            match ask(&reason) {
                crate::presence::Presence::Declined => Ok(json!({ "declined": true })),
                crate::presence::Presence::Confirmed | crate::presence::Presence::Unavailable => match act {
                    Some(act) => {
                        let Value::String(secret) = read(name)? else { return Ok(Value::Null) };
                        let secret = zeroize::Zeroizing::new(secret);
                        Ok(json!(signer().lock().unwrap_or_else(|e| e.into_inner()).hold_for_act(&secret, public, act)))
                    }
                    None => hold(name, Kind::Sign, public),
                },
            }
        }
        "unlock" => {
            entry(name)?;
            let reason = args.get(1).and_then(Value::as_str).unwrap_or_default();
            match ask(reason) {
                crate::presence::Presence::Declined => Ok(json!({ "declined": true })),
                crate::presence::Presence::Confirmed | crate::presence::Presence::Unavailable => read(name),
            }
        }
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

    #[test]
    fn an_identity_is_told_by_its_name() {
        let key = "ab".repeat(32);
        assert!(is_identity(&format!("identity/{key}")));
        assert!(is_identity(&format!("people/ada/identity/{key}")));
        assert!(is_identity(&format!("identity/02{key}")));
        assert!(!is_identity("features.references-zotero/key"));
        assert!(!is_identity(&format!("identity/{key}x")));
        assert!(!is_identity(&format!("voices/{key}")));
    }

    #[test]
    fn a_recovery_key_is_told_by_its_name_and_not_given_by_get() {
        let key = "cd".repeat(32);
        assert!(is_recovery(&format!("recovery/{key}")));
        assert!(is_recovery(&format!("people/ada/recovery/{key}")));
        assert!(!is_recovery(&format!("signing/{key}")));
        assert!(!is_recovery(&format!("recovery/{key}x")));
        assert!(answer("get", &[json!(format!("recovery/{key}"))]).is_err());
    }

    #[test]
    fn this_devices_keys_are_given_to_the_signer_alone() {
        let key = "ab".repeat(32);
        assert_eq!(is_held(&format!("signing/{key}")), Some(Kind::Sign));
        assert_eq!(is_held(&format!("people/ada/box/{key}")), Some(Kind::Box));
        assert_eq!(is_held(&format!("xwing/{key}")), Some(Kind::Xwing));
        assert_eq!(is_held(&format!("device/{key}")), None);
        assert_eq!(is_held("settings-key"), None);
        assert!(answer("get", &[json!(format!("signing/{key}"))]).unwrap_err().contains("signer"));
        // Held only as what it is, made only where its name says what it is.
        assert!(answer("hold", &[json!(format!("signing/{key}")), json!("box"), json!(key)]).is_err());
        assert!(answer("make", &[json!("signing/"), json!("box")]).is_err());
        assert!(answer("unlockHold", &[json!(format!("signing/{key}")), json!("x"), json!(key)]).is_err());
    }

    #[test]
    fn an_identity_is_given_only_by_unlock_and_never_when_declined() {
        let name = format!("identity/{}", "ab".repeat(32));
        // Refused before the store is touched: no get reads it.
        let refused = answer_with("get", &[json!(name)], |_| unreachable!()).unwrap_err();
        assert!(refused.contains("confirm it is you"));
        // Declined: nothing read, said so; the reason passed on as the host gave it.
        let asked = std::cell::RefCell::new(String::new());
        let declined = answer_with("unlock", &[json!(name), json!("add Ada’s iPhone to your devices")], |r| {
            *asked.borrow_mut() = r.to_string();
            crate::presence::Presence::Declined
        });
        // Where the store itself is not there (a test machine), the name is refused first: nothing asked.
        if keyring::Entry::store_status().is_ok() {
            assert_eq!(declined.unwrap(), json!({ "declined": true }));
            assert_eq!(*asked.borrow(), "add Ada’s iPhone to your devices");
        }
    }

    #[test]
    fn an_act_is_asked_in_the_signers_words_not_the_hosts() {
        let key = "ab".repeat(32);
        let name = format!("identity/{key}");
        let act = json!({ "t": "add", "name": "Ada’s iPhone", "key": "cd".repeat(32) }).to_string();
        let asked = std::cell::RefCell::new(String::new());
        let declined = answer_with("unlockHold", &[json!(name), json!("do something else entirely"), json!(key), json!(act)], |r| {
            *asked.borrow_mut() = r.to_string();
            crate::presence::Presence::Declined
        });
        if keyring::Entry::store_status().is_ok() {
            assert_eq!(declined.unwrap(), json!({ "declined": true }));
            assert_eq!(*asked.borrow(), "add “Ada’s iPhone” (cdcdcdcd…) to your devices");
        }
        // Not an act: refused before anything is asked.
        assert!(answer_with("unlockHold", &[json!(name), json!("x"), json!(key), json!(r#"{"t":"steal"}"#)], |_| unreachable!()).is_err());
    }
}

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
// The identity's key (`identity/<public key>`, after a person's folder on a device several people use) is never given
// to the host: read into the app's signer for an act the person started and confirmed (`unlockHold`, its dialog worded
// from the act, presence.rs), never by `get` or `unlock`. The recovery key (`recovery/<public key>`) is given by
// `unlock` alone, once the person says it is them, in the app's own words (0971; the security audit of 2026-12-20, CK-2).
//
// The app's signer (0743, step 2: core/signer) holds this device's signing and box keys, and the identity's for an act
// you start: read into it from the store (`hold`, `unlockHold`) or made there (`make`), never given to the host, which
// asks the signer by their public halves over the channel it was started with (host.rs). `get` gives none of them, and
// `set` writes none (only `make` does, so a key read by its name is one the host never had); nor does it write over an
// identity's or a recovery key kept. Names are told apart in lower case (the store may not tell cases apart: Windows).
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

/// The key kept by this name read into the signer: whether it is `public`'s (held, then, as this device's own: only
/// `make` puts a key under such a name), or null where none is kept. Another key's: nothing held.
fn hold(name: &str, kind: Kind, public: &str) -> Result<Value, String> {
    let Value::String(secret) = read(name)? else { return Ok(Value::Null) };
    let secret = zeroize::Zeroizing::new(secret);
    Ok(json!(signer().lock().unwrap_or_else(|e| e.into_inner()).hold_stored(kind, &secret, public)))
}

/// Whether two secrets are the same, in a time that does not say where they differ.
fn same(a: &str, b: &str) -> bool {
    a.len() == b.len() && a.bytes().zip(b.bytes()).fold(0u8, |d, (x, y)| d | (x ^ y)) == 0
}

/// What the dialog says as the recovery key is given (0577): the app's words, never the host's.
const RECOVERY_WORDS: &str = "use your recovery key";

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
    // What a name is, told in lower case: a store that does not tell cases apart reads `Identity/…` as `identity/…`.
    let lower = name.to_ascii_lowercase();
    let (identity, recovery, held) = (is_identity(&lower), is_recovery(&lower), is_held(&lower));
    match method {
        "get" if identity => Err("Your identity’s key is read only into the app’s signer, for an act you confirm (keyStore.unlockHold).".into()),
        "get" if recovery => Err("Your recovery key is given only once you confirm it is you (keyStore.unlock).".into()),
        "get" if held.is_some() => Err("This device’s keys are read only into the app’s signer (keyStore.hold).".into()),
        "get" => read(name),
        "hold" => {
            let kind = match (held, args.get(1).and_then(Value::as_str)) {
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
            let (public, kept) = signer().lock().unwrap_or_else(|e| e.into_inner()).make_stored(kind);
            // An X-Wing key by its first 64 hex digits (0755): the whole is longer than some stores take a name.
            let named = format!("{name}{}", public.get(..64).unwrap_or(&public));
            if let Err(e) = entry(&named).and_then(|en| en.set_password(&kept).map_err(|e| e.to_string())) {
                signer().lock().unwrap_or_else(|e| e.into_inner()).forget(kind, &public);
                return Err(e);
            }
            Ok(json!(public))
        }
        "unlockHold" => {
            if !identity {
                return Err("Only your identity’s key is held so.".into());
            }
            entry(name)?;
            // The act it is read for (0743, step 5), declared always (0971): the dialog worded from it, never from the
            // host's words, and the key, held, signing only what it signs. None, or not one: refused, nothing asked.
            let act = args.get(3).and_then(Value::as_str).ok_or("Your identity’s key is read only for an act you start, declared.")?;
            let act = kuraa_signer::Act::parse(act).map_err(|e| e.to_string())?;
            let public = args.get(2).and_then(Value::as_str).unwrap_or_default();
            match ask(&act.words()) {
                crate::presence::Presence::Declined => Ok(json!({ "declined": true })),
                crate::presence::Presence::Confirmed | crate::presence::Presence::Unavailable => {
                    let Value::String(secret) = read(name)? else { return Ok(Value::Null) };
                    let secret = zeroize::Zeroizing::new(secret);
                    Ok(json!(signer().lock().unwrap_or_else(|e| e.into_inner()).hold_for_act(&secret, public, act)))
                }
            }
        }
        // The recovery key alone (0577: shown as words to save, used in a recovery), in the app's words.
        "unlock" if !recovery => Err("Only your recovery key is given so; your identity’s key is read only into the app’s signer (keyStore.unlockHold).".into()),
        "unlock" => {
            entry(name)?;
            match ask(RECOVERY_WORDS) {
                crate::presence::Presence::Declined => Ok(json!({ "declined": true })),
                crate::presence::Presence::Confirmed | crate::presence::Presence::Unavailable => read(name),
            }
        }
        "set" if held.is_some() => Err("This device’s keys are put in the store only by the app’s signer (keyStore.make).".into()),
        "set" => {
            let secret = args.get(1).and_then(Value::as_str).ok_or("No secret was given.")?;
            // An identity's or a recovery key kept is never written over (made, moved or recovered, each is a new name):
            // the same secret again is nothing to do.
            if identity || recovery {
                if let Value::String(kept) = read(name)? {
                    let kept = zeroize::Zeroizing::new(kept);
                    return if same(&kept, secret) { Ok(Value::Null) } else { Err("A key kept under this name is never written over.".into()) };
                }
            }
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

    // The security audit of 2026-12-20, CK-2: `unlock` gave any name's secret, the identity's too, after a dialog in the
    // host's words, and `unlockHold` held the identity's key for no act. Each refused now before anything is asked.
    #[test]
    fn an_identity_is_never_given_to_the_host_nor_held_for_no_act() {
        let key = "ab".repeat(32);
        let name = format!("identity/{key}");
        // Refused before the store is touched or the person asked: no get, no unlock reads it.
        let refused = answer_with("get", &[json!(name)], |_| unreachable!()).unwrap_err();
        assert!(refused.contains("unlockHold"));
        for n in [name.clone(), format!("people/ada/identity/{key}"), format!("signing/{key}"), format!("box/{key}"), format!("xwing/{key}"), "settings-key".into()] {
            assert!(answer_with("unlock", &[json!(n), json!("open your notes")], |_| unreachable!()).is_err(), "{n}");
        }
        // Held only for an act declared, and one that is an act.
        assert!(answer_with("unlockHold", &[json!(name), json!("open your notes"), json!(key)], |_| unreachable!()).is_err());
        assert!(answer_with("unlockHold", &[json!(name), json!("open your notes"), json!(key), json!(null)], |_| unreachable!()).is_err());
        // Told in lower case: a store that does not tell cases apart gives nothing by another case.
        assert!(answer_with("get", &[json!(format!("Identity/{key}"))], |_| unreachable!()).is_err());
        assert!(answer_with("get", &[json!(format!("people/ada/SIGNING/{}", key.to_uppercase()))], |_| unreachable!()).is_err());
        assert!(answer_with("unlock", &[json!(format!("IDENTITY/{key}")), json!("x")], |_| unreachable!()).is_err());
    }

    #[test]
    fn the_recovery_key_is_given_by_unlock_in_the_apps_words() {
        let name = format!("recovery/{}", "cd".repeat(32));
        let asked = std::cell::RefCell::new(String::new());
        let declined = answer_with("unlock", &[json!(name), json!("open your notes")], |r| {
            *asked.borrow_mut() = r.to_string();
            crate::presence::Presence::Declined
        });
        // Where the store itself is not there (a test machine), the name is refused first: nothing asked.
        if keyring::Entry::store_status().is_ok() {
            assert_eq!(declined.unwrap(), json!({ "declined": true }));
            assert_eq!(*asked.borrow(), "use your recovery key");
        }
    }

    #[test]
    fn this_devices_keys_are_put_in_the_store_by_make_alone() {
        let key = "ab".repeat(32);
        for n in [format!("signing/{key}"), format!("people/ada/box/{key}"), format!("xwing/{key}"), format!("Signing/{key}")] {
            assert!(answer_with("set", &[json!(n), json!("00".repeat(64))], |_| unreachable!()).unwrap_err().contains("make"), "{n}");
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

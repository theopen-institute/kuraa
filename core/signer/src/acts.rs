// The identity's acts as the signer reads them (0743, step 5; changes 0578): an act the person starts is declared with
// the ask for the identity's key (the app's `keyStore.unlockHold`); the dialog asking that it is them is worded from it
// here, not by the host, and the key read for it signs, for that act, only what the act signs. The same rules as the
// host's (core/host/src/signerActs.ts), checked against them by the shared vectors (dev/tests/fixtures/signer/vectors.json).
//
// What an act may sign with the identity's key, besides this device's own word (a statement, a vouch or a key's name
// for one of this device's own signing keys, which any act may renew): `add` a device, those for the key added; `move`
// the identity, its move to the key moved to; `remove` a device, its key's revocation and the server keeping the
// identity told of it; `owner`, a workspace handed on (0979) to the one it names (`to`: an identity's ID, or `l:` and a
// link's ID); `retire`, the identity retired into another (1010), the one it names (`to`): each workspace of its
// handed on to it, its word that it goes on as it, its servers handed on, this device's own key let go of; `server`, a
// request to one of your servers as you; `server-device`, a server made one of your
// devices (its requests, and the key it gives vouched for, not known before it is given); `own`, nothing besides. And in
// any act, a device of yours' X-Wing key named (0755: `kuraa-xwing`), where the statement carries that device's own word
// for it, its signing key's signature, checked here: the identity names no X-Wing key a device did not say.
use ed25519_dalek::{Signature, Verifier, VerifyingKey};
use serde_json::Value;

use crate::signer::Refused;

/// An act as it is declared: what the dialog says, and what it may sign.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Act {
    Own { what: String },
    Add { name: String, key: String },
    Move { name: String, key: String },
    Remove { name: String, key: String },
    Owner { name: String, to: String },
    Retire { name: String, to: String },
    Server { server: String, what: String },
    ServerDevice { server: String },
}

/// Whom a handover is to (0979): an identity's ID, or `l:` and a link's ID.
fn is_handed_to(s: &str) -> bool {
    let hex = |t: &str, n: usize| t.len() == n && t.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'));
    hex(s, 64) || s.strip_prefix("l:").is_some_and(|l| hex(l, 16))
}

fn is_key(s: &str) -> bool {
    (s.len() == 64 || s.len() == 66) && s.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
}

/// A name or a phrase as the dialog says it: no control characters, at most 80.
fn plain(s: &str) -> String {
    s.chars().filter(|&c| c >= ' ' && c != '\u{7f}').take(80).collect()
}

fn short(key: &str) -> String {
    format!("{}…", key.get(..8).unwrap_or(key))
}

fn hex_of(s: &str, len: usize) -> Option<Vec<u8>> {
    if s.len() != len * 2 || !s.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f')) {
        return None;
    }
    (0..len).map(|i| u8::from_str_radix(&s[i * 2..i * 2 + 2], 16).ok()).collect()
}

/// Whether an X-Wing statement's fields (kind, key, person, X-Wing key, number, the key's word) carry the device's own
/// word for its X-Wing key: its signing key's (Ed25519) signature over `kuraa-xwing-key`, the key, the X-Wing key.
pub fn xwing_said_by_key(f: &[&str]) -> bool {
    if f.len() != 6 {
        return false;
    }
    let (key, xwing, proof) = (f[1], f[3], f[5]);
    let (Some(k), Some(_), Some(p)) = (hex_of(key, 32), hex_of(xwing, 1216), hex_of(proof, 64)) else {
        return false;
    };
    let Ok(vk) = VerifyingKey::from_bytes(&k.try_into().unwrap()) else {
        return false;
    };
    let sig = Signature::from_bytes(&p.try_into().unwrap());
    vk.verify(format!("kuraa-xwing-key\0{key}\0{xwing}").as_bytes(), &sig).is_ok()
}

/// Kinds that say what one key is among a person's devices, the key their second field.
const ABOUT_A_KEY: [&str; 5] = ["kuraa-vouch", "kuraa-vouch-held", "kuraa-device", "kuraa-device-2", "kuraa-key-name"];

impl Act {
    /// An act declared (JSON), read.
    pub fn parse(text: &str) -> Result<Act, Refused> {
        let v: Value = serde_json::from_str(text).map_err(|_| Refused("Not held: the act is not one.".into()))?;
        let field = |k: &str| v.get(k).and_then(Value::as_str).map(str::to_string);
        let named = |make: fn(String, String) -> Act| match (field("name"), field("key")) {
            (Some(name), Some(key)) if is_key(&key) => Some(make(name, key)),
            _ => None,
        };
        let act = match v.get("t").and_then(Value::as_str) {
            Some("own") => field("what").map(|what| Act::Own { what }),
            Some("add") => named(|name, key| Act::Add { name, key }),
            Some("move") => named(|name, key| Act::Move { name, key }),
            Some("remove") => named(|name, key| Act::Remove { name, key }),
            Some("owner") => match (field("name"), field("to")) {
                (Some(name), Some(to)) if is_handed_to(&to) => Some(Act::Owner { name, to }),
                _ => None,
            },
            Some("retire") => match (field("name"), field("to")) {
                (Some(name), Some(to)) if hex_of(&to, 32).is_some() => Some(Act::Retire { name, to }),
                _ => None,
            },
            Some("server") => field("server").zip(field("what")).map(|(server, what)| Act::Server { server, what }),
            Some("server-device") => field("server").map(|server| Act::ServerDevice { server }),
            _ => None,
        };
        act.ok_or_else(|| Refused("Not held: the act is not one.".into()))
    }

    /// What the dialog says of it: it finishes "Kuraa is trying to …".
    pub fn words(&self) -> String {
        match self {
            Act::Own { what } => plain(what),
            Act::Add { name, key } => format!("add “{}” ({}) to your devices", plain(name), short(key)),
            Act::Move { name, key } => format!("move your identity to “{}” ({})", plain(name), short(key)),
            Act::Remove { name, key } => format!("remove “{}” ({}) from your devices", plain(name), short(key)),
            Act::Owner { name, .. } => format!("make “{}” the owner of a workspace", plain(name)),
            Act::Retire { name, to } => format!("retire your identity, “{}” ({}) taking its place", plain(name), short(to)),
            Act::Server { server, what } => format!("act as you on {}: {}", plain(server), plain(what)),
            Act::ServerDevice { server } => format!("make {} one of your devices", plain(server)),
        }
    }

    /// Whether the identity's key may sign `message` for it. `own`: whether a key is one of this device's own signing
    /// keys (those the signer holds that no act holds).
    pub fn permits(&self, message: &[u8], own: &dyn Fn(&str) -> bool) -> bool {
        let text: String = message.iter().map(|&b| b as char).collect();
        let f: Vec<&str> = text.split('\0').collect();
        let kind = f.first().copied().unwrap_or_default();
        let subject = f.get(1).copied();
        let key_of = |a: &Act| match a {
            Act::Add { key, .. } | Act::Move { key, .. } | Act::Remove { key, .. } => Some(key.clone()),
            _ => None,
        };
        if ABOUT_A_KEY.contains(&kind) {
            return subject.is_some_and(|s| own(s))
                || (matches!(self, Act::Add { .. }) && subject.map(str::to_string) == key_of(self))
                || matches!(self, Act::ServerDevice { .. });
        }
        match kind {
            "kuraa-xwing" => xwing_said_by_key(&f),
            "kuraa-revoke-key" => {
                (matches!(self, Act::Remove { .. }) && subject.map(str::to_string) == key_of(self))
                    || (matches!(self, Act::Retire { .. }) && subject.is_some_and(own))
            }
            "kuraa-handover" => matches!(self, Act::Owner { to, .. } | Act::Retire { to, .. } if f.len() == 6 && f[3] == to),
            // That it goes on as the one it names (1010); or as itself, taking that back, in any act.
            "kuraa-goes-on" => f.len() == 5 && (f[3] == f[2] || matches!(self, Act::Retire { to, .. } if f[3] == to)),
            "kuraa-account-gone" => matches!(self, Act::Remove { .. }) && f.get(3).map(|s| s.to_string()) == key_of(self),
            "kuraa-identity" => matches!(self, Act::Move { .. }) && f.get(2) == Some(&"mov") && f.get(7).map(|s| s.to_string()) == key_of(self),
            "kuraa-server-add/1" => matches!(self, Act::Server { .. } | Act::ServerDevice { .. } | Act::Retire { .. }),
            _ => false,
        }
    }
}

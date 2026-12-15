// What each role's key signs (0743, step 1): the kinds of signed text, read from the file the host's signer reads too,
// so both refuse the same asks.
use std::collections::{HashMap, HashSet};
use std::sync::OnceLock;

use serde::Deserialize;

use crate::signer::Role;

#[derive(Deserialize)]
struct Rules {
    roles: HashMap<String, Vec<String>>,
    #[serde(rename = "ownKey")]
    own_key: Vec<String>,
    #[serde(rename = "serverAdd")]
    server_add: HashMap<String, String>,
    #[serde(default)]
    opens: Vec<String>,
}

struct Read {
    identity: HashSet<String>,
    device: HashSet<String>,
    own_key: HashSet<String>,
    server_add_identity: String,
    server_add_device: String,
    opens: HashSet<String>,
}

fn rules() -> &'static Read {
    static RULES: OnceLock<Read> = OnceLock::new();
    RULES.get_or_init(|| {
        let r: Rules = serde_json::from_str(include_str!("../../../packages/host/src/signerRoles.json")).expect("signerRoles.json");
        let set = |role: &str| r.roles.get(role).map(|v| v.iter().cloned().collect()).unwrap_or_default();
        Read {
            identity: set("identity"),
            device: set("device"),
            own_key: r.own_key.iter().cloned().collect(),
            server_add_identity: r.server_add.get("identity").cloned().unwrap_or_default(),
            server_add_device: r.server_add.get("device").cloned().unwrap_or_default(),
            opens: r.opens.iter().cloned().collect(),
        }
    })
}

/// A message's fields as far as they are read here: the kind, and the next (latin1: the fields read are ASCII).
fn fields(message: &[u8]) -> (String, Option<String>) {
    let head: String = message[..message.len().min(512)].iter().map(|&b| b as char).collect();
    if head.starts_with("SSHSIG") {
        return ("SSHSIG".into(), None);
    }
    let mut parts = head.splitn(3, '\0');
    let kind = parts.next().unwrap_or_default().to_string();
    (kind, parts.next().map(str::to_string))
}

/// A message's kind as the log of what was signed says it (signed.rs): its first field's printable characters, at most
/// 40, or "unnamed" (signerCore.ts, kindSaid).
pub fn kind_said(message: &[u8]) -> String {
    let (kind, _) = fields(message);
    let shown: String = kind.chars().filter(|c| ('\x21'..='\x7e').contains(c)).take(40).collect();
    if shown.is_empty() {
        "unnamed".into()
    } else {
        shown
    }
}

fn key_of(role: Role) -> &'static str {
    match role {
        Role::Identity => "an identity's key",
        Role::Device => "a device's key",
    }
}

/// Why a role may not sign this message, or None where it may. `key`: the signing key's public half, hex.
pub fn refusal(role: Role, message: &[u8], key: &str) -> Option<String> {
    let r = rules();
    let (kind, second) = fields(message);
    let signs = match role {
        Role::Identity => &r.identity,
        Role::Device => &r.device,
    };
    if kind.is_empty() || !signs.contains(&kind) {
        let named = if kind.is_empty() { "unnamed".to_string() } else { format!("\"{}\"", kind.chars().take(40).collect::<String>()) };
        return Some(format!("{} signs no {named} message", key_of(role)));
    }
    if role == Role::Device && r.own_key.contains(&kind) && second.as_deref() != Some(key) {
        return Some(format!("a device's key speaks for no key but its own ({kind})"));
    }
    if kind == "kuraa-server-add/1" {
        let wanted = match role {
            Role::Identity => &r.server_add_identity,
            Role::Device => &r.server_add_device,
        };
        if second.as_deref() != Some(wanted.as_str()) {
            return Some(format!("{} signs no server-add \"{}\"", key_of(role), second.unwrap_or_default()));
        }
    }
    None
}

/// Why nothing sealed for `purpose` is opened for the host, or None where it is (0802: signerRoles.json's `opens`, as
/// signerCore.ts's openRefusal). An epoch's lockbox is opened into the signer alone, never so.
pub fn open_refusal(purpose: &str) -> Option<String> {
    if rules().opens.contains(purpose) {
        return None;
    }
    let named = if purpose.is_empty() { "no purpose".to_string() } else { format!("\"{}\"", purpose.chars().take(40).collect::<String>()) };
    Some(format!("nothing sealed for {named} is opened for the host"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opens_for_the_host_only_what_is_listed() {
        assert_eq!(open_refusal("kuraa-settings-key"), None);
        assert!(open_refusal(&format!("kuraa-lockbox:{}", "ab".repeat(32))).is_some());
        assert!(open_refusal("").unwrap().contains("no purpose"));
    }

    #[test]
    fn each_role_signs_its_own_kinds() {
        let key = "ab".repeat(32);
        assert_eq!(refusal(Role::Device, b"kuraa-policy\0x", &key), None);
        assert!(refusal(Role::Identity, b"kuraa-policy\0x", &key).is_some());
        assert_eq!(refusal(Role::Identity, b"kuraa-identity\0x", &key), None);
        assert_eq!(refusal(Role::Device, b"SSHSIG\0\0\0\x01", &key), None);
        assert!(refusal(Role::Device, b"", &key).unwrap().contains("unnamed"));
    }

    #[test]
    fn a_device_vouches_only_for_its_own_key() {
        let key = "ab".repeat(32);
        assert_eq!(refusal(Role::Device, format!("kuraa-vouch\0{key}\0x").as_bytes(), &key), None);
        assert!(refusal(Role::Device, format!("kuraa-vouch\0{}\0x", "cd".repeat(32)).as_bytes(), &key).is_some());
        assert_eq!(refusal(Role::Identity, format!("kuraa-vouch\0{}\0x", "cd".repeat(32)).as_bytes(), &key), None);
    }

    #[test]
    fn a_server_add_is_said_by_its_role() {
        let key = "ab".repeat(32);
        assert_eq!(refusal(Role::Identity, b"kuraa-server-add/1\0as\0x", &key), None);
        assert!(refusal(Role::Identity, b"kuraa-server-add/1\0device\0x", &key).is_some());
        assert_eq!(refusal(Role::Device, b"kuraa-server-add/1\0device\0x", &key), None);
    }
}

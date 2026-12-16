// What the signer signed (0743, step 5): each signature asked of it, counted by role, kind and key since it started,
// and the last few hundred kept, refused or not, as the signer inside the host keeps them (signerCore.ts, Signings).
// Shown in Settings › You under this device (*What this device signed*): the device's asks are not shown as they come
// (*Decided* 3), but what it signed can be looked at, and a rule for a burst of an unusual kind made from it later.
use std::collections::{BTreeMap, VecDeque};
use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::{json, Value};

use crate::roles::kind_said;
use crate::signer::Role;

/// How many of the last asks are kept.
pub const KEPT: usize = 300;
/// How many role, kind and key together are counted apart; those after, together as "other".
const COUNTED: usize = 1000;

struct Entry {
    at: u64,
    role: Role,
    kind: String,
    key: String,
    refused: Option<String>,
}

/// The signatures asked of this signer since it started.
pub struct Signings {
    since: u64,
    recent: VecDeque<Entry>,
    counts: BTreeMap<(&'static str, String, String), (u64, u64)>,
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

impl Default for Signings {
    fn default() -> Self {
        Signings { since: now(), recent: VecDeque::new(), counts: BTreeMap::new() }
    }
}

impl Signings {
    /// A signature asked of `key` in `role`: made, or refused and why.
    pub fn add(&mut self, role: Role, message: &[u8], key: &str, refused: Option<&str>) {
        let kind = kind_said(message);
        let key: String = key.chars().take(66).collect();
        let mut counted = (role.name(), kind.clone(), key.clone());
        if !self.counts.contains_key(&counted) && self.counts.len() >= COUNTED {
            counted = (role.name(), "other".into(), String::new());
        }
        let c = self.counts.entry(counted).or_default();
        if refused.is_some() {
            c.1 += 1;
        } else {
            c.0 += 1;
        }
        self.recent.push_back(Entry { at: now(), role, kind, key, refused: refused.map(str::to_string) });
        if self.recent.len() > KEPT {
            self.recent.pop_front();
        }
    }

    /// The log as the host reads it: `{ since, counts: [{ role, kind, key, signed, refused }], recent: [{ at, role, kind, key, refused? }] }`.
    pub fn json(&self) -> Value {
        let counts: Vec<Value> = self
            .counts
            .iter()
            .map(|((role, kind, key), (signed, refused))| json!({ "role": role, "kind": kind, "key": key, "signed": signed, "refused": refused }))
            .collect();
        let recent: Vec<Value> = self
            .recent
            .iter()
            .map(|e| {
                let mut v = json!({ "at": e.at, "role": e.role.name(), "kind": e.kind, "key": e.key });
                if let Some(why) = &e.refused {
                    v["refused"] = json!(why);
                }
                v
            })
            .collect();
        json!({ "since": self.since, "counts": counts, "recent": recent })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_each_kind_and_keeps_the_last_few_hundred() {
        let mut s = Signings::default();
        for _ in 0..KEPT {
            s.add(Role::Device, b"kuraa-policy\0x", "ab", None);
        }
        s.add(Role::Identity, b"kuraa-policy\0x", "cd", Some("an identity's key signs no \"kuraa-policy\" message"));
        s.add(Role::Device, b"\x01\x02weird kind\0x", "ab", Some("no"));
        let v = s.json();
        assert_eq!(v["recent"].as_array().unwrap().len(), KEPT);
        let counts = v["counts"].as_array().unwrap();
        let policy = counts.iter().find(|c| c["role"] == "device" && c["kind"] == "kuraa-policy").unwrap();
        assert_eq!((policy["signed"].as_u64(), policy["refused"].as_u64()), (Some(KEPT as u64), Some(0)));
        assert!(counts.iter().any(|c| c["role"] == "identity" && c["refused"] == 1));
        // What is not printable is left out of a kind as it is said.
        assert!(counts.iter().any(|c| c["kind"] == "weirdkind"));
        assert_eq!(v["recent"][KEPT - 1]["refused"], "no");
    }
}

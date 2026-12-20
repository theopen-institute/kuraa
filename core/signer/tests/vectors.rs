// The asks answered as libsodium answers them (0743, step 2): the vectors the host's own signer is checked against too
// (core/host/test/signerVectors.test.ts), made by core/host/scripts/signer-vectors.ts.
use std::sync::Mutex;

use kuraa_signer::signer::{hex, unhex};
use kuraa_signer::wire::{answer, ask_of, op, NO, OK, REFUSED};
use kuraa_signer::{Act, Kind, Role, Signer};
use serde_json::Value;

fn vectors() -> Value {
    serde_json::from_str(include_str!("../../../dev/tests/fixtures/signer/vectors.json")).unwrap()
}

fn bytes(v: &Value) -> Vec<u8> {
    unhex(v.as_str().unwrap()).unwrap()
}

fn held() -> (Signer, Value) {
    let v = vectors();
    let mut s = Signer::new();
    for k in ["ada", "device"] {
        let name = s.adopt(Kind::Sign, &bytes(&v["keys"][k]["secretKey"]), None).unwrap();
        assert_eq!(name, v["keys"][k]["publicKey"].as_str().unwrap());
    }
    let b = &v["keys"]["box"];
    assert_eq!(s.adopt(Kind::Box, &bytes(&b["secretKey"]), Some(&bytes(&b["publicKey"]))).unwrap(), b["publicKey"].as_str().unwrap());
    let x = &v["keys"]["xwing"];
    assert_eq!(s.adopt(Kind::Xwing, &bytes(&x["secretKey"]), None).unwrap(), x["publicKey"].as_str().unwrap());
    (s, v)
}

#[test]
fn says_and_holds_the_identitys_acts_as_the_host_reads_them() {
    let v = vectors();
    let device = v["keys"]["device"]["publicKey"].as_str().unwrap().to_string();
    let own = |k: &str| k == device;
    for a in v["acts"].as_array().unwrap() {
        let act = Act::parse(&a["act"].to_string()).unwrap();
        assert_eq!(act.words(), a["words"].as_str().unwrap(), "{a}");
        for c in a["checks"].as_array().unwrap() {
            assert_eq!(act.permits(&bytes(&c["message"]), &own), c["permits"].as_bool().unwrap(), "{} {}", a["act"], c["message"]);
        }
    }
}

#[test]
fn an_act_s_key_signs_only_what_the_act_signs() {
    let v = vectors();
    let ada = &v["keys"]["ada"];
    let device = &v["keys"]["device"];
    let mut s = Signer::new();
    // This device's own key: read from the key store under its own name (0968).
    assert!(s.hold_stored(Kind::Sign, device["secretKey"].as_str().unwrap(), device["publicKey"].as_str().unwrap()));
    let other = "ab".repeat(32);
    let act = Act::parse(&serde_json::json!({ "t": "remove", "name": "old laptop", "key": other }).to_string()).unwrap();
    let public = ada["publicKey"].as_str().unwrap();
    assert!(s.hold_for_act(ada["secretKey"].as_str().unwrap(), public, act));
    // What it was read for, and this device's own word: signed.
    assert!(s.sign(Role::Identity, public, format!("kuraa-revoke-key\0{other}").as_bytes()).is_ok());
    assert!(s.sign(Role::Identity, public, format!("kuraa-device-2\0{}\0id\0Ada\0box\0\0\01", device["publicKey"].as_str().unwrap()).as_bytes()).is_ok());
    // Anything else, whatever role the host says: refused, and said why.
    let refused = s.sign(Role::Identity, public, format!("kuraa-vouch\0{other}\0id\0Ada").as_bytes()).unwrap_err();
    assert!(refused.0.contains("remove “old laptop”"), "{refused}");
    assert!(s.sign(Role::Device, public, b"kuraa-policy\0x").is_err());
    // Let go of as the act ends: nothing signed by it after.
    s.forget(Kind::Sign, public);
    assert!(s.sign(Role::Identity, public, format!("kuraa-revoke-key\0{other}").as_bytes()).is_err());
    // A key given to hold (in hand) is no act's: as before.
    s.adopt(Kind::Sign, &bytes(&ada["secretKey"]), None).unwrap();
    assert!(s.sign(Role::Identity, public, format!("kuraa-vouch\0{other}\0id\0Ada").as_bytes()).is_ok());
}

// The security audit of 2026-12-20, CK-5: any signing key the host gave the signer counted as this device's own, so an
// act's key vouched for a key whose secret the host kept.
#[test]
fn an_act_renews_the_word_of_this_devices_own_keys_alone_never_one_the_host_gave() {
    let v = vectors();
    let ada = &v["keys"]["ada"];
    let device = &v["keys"]["device"];
    let public = ada["publicKey"].as_str().unwrap();
    let mut s = Signer::new();
    let device_2 = |k: &str| format!("kuraa-device-2\0{k}\0id\0Ada\0box\0\0\01");
    // Given by the host (its secret in the host's hands), read from a file the host could write, or read by a name
    // that is not its own: held, or not, but never this device's own.
    let given = s.adopt(Kind::Sign, &bytes(&device["secretKey"]), None).unwrap();
    let (made, kept) = Signer::new().make(Kind::Sign);
    assert!(s.hold_matching(Kind::Sign, &kept, &made));
    let (elsewhere, kept_elsewhere) = Signer::new().make(Kind::Sign);
    assert!(!s.hold_stored(Kind::Sign, &kept_elsewhere, &"cd".repeat(32)));
    assert!(!s.holds(Kind::Sign, &elsewhere));
    // Made for the key store, or read from it under its own name: its own.
    let (stored, _) = s.make_stored(Kind::Sign);
    let (read, kept_read) = Signer::new().make(Kind::Sign);
    assert!(s.hold_stored(Kind::Sign, &kept_read, &read));
    // Read by another's name, a key held already is held as it was: still its own.
    assert!(!s.hold_stored(Kind::Sign, &kept_read, &"cd".repeat(32)));
    assert!(s.holds(Kind::Sign, &read));
    let act = Act::parse(&serde_json::json!({ "t": "own", "what": "say your name" }).to_string()).unwrap();
    assert!(s.hold_for_act(ada["secretKey"].as_str().unwrap(), public, act));
    for k in [&given, &made] {
        let refused = s.sign(Role::Identity, public, device_2(k).as_bytes()).unwrap_err();
        assert!(refused.0.contains("signs no such message"), "{refused}");
    }
    for k in [&stored, &read] {
        assert!(s.sign(Role::Identity, public, device_2(k).as_bytes()).is_ok(), "{k}");
    }
    // Held for an act by a name not its own: nothing held, and this device's own key held as it was.
    let act = Act::parse(&serde_json::json!({ "t": "own", "what": "x" }).to_string()).unwrap();
    assert!(!s.hold_for_act(&kept_read, &"cd".repeat(32), act));
    assert!(s.sign(Role::Identity, public, device_2(&read).as_bytes()).is_ok());
}

#[test]
fn signs_as_libsodium_and_refuses_what_its_role_does_not_sign() {
    let (mut s, v) = held();
    for ask in v["signs"].as_array().unwrap() {
        let role = Role::named(ask["role"].as_str().unwrap()).unwrap();
        let key = v["keys"][ask["key"].as_str().unwrap()]["publicKey"].as_str().unwrap();
        let said = s.sign(role, key, &bytes(&ask["message"]));
        match ask["signature"].as_str() {
            Some(sig) => assert_eq!(hex(&said.unwrap()), sig, "{ask}"),
            None => assert!(said.is_err(), "{ask}"),
        }
    }
    // A key not held signs nothing.
    assert!(s.sign(Role::Device, &"00".repeat(32), b"kuraa-policy\0x").is_err());
}

#[test]
fn gives_the_host_nothing_sealed_to_a_box_key() {
    // An X25519 box binds no purpose (0802): what was sealed to a box key is opened for the host no more (0871).
    let (s, v) = held();
    let b = v["keys"]["box"]["publicKey"].as_str().unwrap();
    for o in v["opens"].as_array().unwrap() {
        assert!(s.open(b, &bytes(&o["sealed"]), "kuraa-settings-key").is_err());
    }
}

#[test]
fn opens_what_was_sealed_xwing_2_to_its_xwing_key_for_its_purpose_as_the_host_seals_it() {
    let (s, v) = held();
    let x = v["keys"]["xwing"]["publicKey"].as_str().unwrap();
    for o in v["xwingOpens"].as_array().unwrap() {
        let purpose = o["purpose"].as_str().unwrap();
        assert_eq!(s.open(x, &bytes(&o["sealed"]), purpose).unwrap(), o["plain"].as_str().map(|p| unhex(p).unwrap()), "{o}");
    }
    // Sealed here: opened by the key alone, for its purpose alone; a byte changed, not at all.
    let mut sealed = kuraa_signer::signer::xwing_seal(&unhex(x).unwrap(), b"to a device", "kuraa-settings-key").unwrap();
    assert_eq!(s.open(x, &sealed, "kuraa-settings-key").unwrap().as_deref(), Some(&b"to a device"[..]));
    assert_eq!(s.open(x, &sealed, "kuraa-account-vault").unwrap(), None);
    let last = sealed.len() - 1;
    sealed[last] ^= 1;
    assert_eq!(s.open(x, &sealed, "kuraa-settings-key").unwrap(), None);
    assert!(kuraa_signer::signer::xwing_seal(&unhex(x).unwrap(), b"x", "").is_err());
    assert!(kuraa_signer::signer::xwing_seal(&unhex(x).unwrap(), b"x", "kuraa-settings-key\0").is_err());
    // Not its own public half: not held.
    let mut other = Signer::new();
    assert!(other.adopt(Kind::Xwing, &bytes(&v["keys"]["xwing"]["secretKey"]), Some(&[7u8; 1216])).is_err());
}

#[test]
fn opens_and_seals_a_lockbox_to_an_xwing_key() {
    let (mut s, v) = held();
    let sp = &v["space"];
    let (w, space) = (sp["workspace"].as_str().unwrap(), sp["space"].as_str().unwrap());
    let x = v["keys"]["xwing"]["publicKey"].as_str().unwrap();
    let later = sp["later"]["id"].as_str().unwrap();
    assert!(!s.lockbox_open(x, &bytes(&sp["later"]["xwingLockbox"]), w, "elsewhere", later));
    // Sealed for another epoch's lockbox (0802): opens as this one's for neither signer.
    assert!(!s.lockbox_open(x, &bytes(&sp["later"]["xwingLockboxElsewhere"]), w, space, later));
    assert!(s.lockbox_open(x, &bytes(&sp["later"]["xwingLockbox"]), w, space, later));
    let again = s.lockbox_seal(later, x).unwrap();
    let (mut t, _) = held();
    assert!(t.lockbox_open(x, &again, w, space, later));
    // Sealed `xwing-1` before 0802: opened still (TRANSITION).
    let (mut u, _) = held();
    assert!(u.lockbox_open(x, &bytes(&sp["later"]["xwingLockboxBefore"]), w, space, later));
}

#[test]
fn gives_the_host_no_lockbox_s_key_whatever_it_asks_it_opened_as() {
    let (mut s, v) = held();
    let sp = &v["space"];
    let x = v["keys"]["xwing"]["publicKey"].as_str().unwrap();
    let b = v["keys"]["box"]["publicKey"].as_str().unwrap();
    let later = sp["later"]["id"].as_str().unwrap();
    let lockbox = bytes(&sp["later"]["xwingLockbox"]);
    for purpose in ["kuraa-settings-key", "kuraa-server-device-vault", "kuraa-account-vault"] {
        assert_eq!(s.open(x, &lockbox, purpose).unwrap(), None);
    }
    assert!(s.open(x, &lockbox, &format!("kuraa-lockbox:{later}")).is_err());
    assert!(s.open(b, &bytes(&sp["later"]["lockbox"]), "kuraa-lockbox").is_err());
    assert!(s.lockbox_open(b, &bytes(&sp["later"]["lockbox"]), sp["workspace"].as_str().unwrap(), sp["space"].as_str().unwrap(), later));
    let sealed = s.lockbox_seal(later, x).unwrap();
    assert_eq!(s.open(x, &sealed, "kuraa-settings-key").unwrap(), None);
    // Sealed `xwing-1` before 0802, which binds no purpose: opened into the signer as a lockbox, never for the host as
    // anything else (0968; the security audit of 2026-12-20, CK-3).
    let before = bytes(&sp["later"]["xwingLockboxBefore"]);
    for purpose in ["kuraa-settings-key", "kuraa-server-device-vault", "kuraa-account-vault"] {
        assert_eq!(s.open(x, &before, purpose).unwrap(), None);
    }
}

#[test]
fn holds_a_box_key_only_with_its_own_public_half() {
    let (mut s, v) = held();
    assert!(s.adopt(Kind::Box, &bytes(&v["keys"]["box"]["secretKey"]), Some(&[7u8; 32])).is_err());
    let mut wrong = bytes(&v["keys"]["ada"]["secretKey"]);
    wrong[40] ^= 1;
    assert!(s.adopt(Kind::Sign, &wrong, None).is_err());
}

#[test]
fn opens_a_space_epoch_by_epoch_from_its_lockbox_and_a_block_in_place() {
    let (mut s, v) = held();
    let sp = &v["space"];
    let (w, space) = (sp["workspace"].as_str().unwrap(), sp["space"].as_str().unwrap());
    let b = v["keys"]["box"]["publicKey"].as_str().unwrap();
    let later = sp["later"]["id"].as_str().unwrap();
    let earlier = sp["earlier"]["id"].as_str().unwrap();
    assert_eq!(kuraa_signer::signer::epoch_id(w, space, &bytes(&sp["later"]["key"])), later);
    // Not the epoch it says: not held.
    assert!(!s.lockbox_open(b, &bytes(&sp["later"]["lockbox"]), w, "elsewhere", later));
    assert!(s.lockbox_open(b, &bytes(&sp["later"]["lockbox"]), w, space, later));
    let ad = bytes(&sp["earlier"]["ad"]);
    assert!(!s.epoch_open_back(later, &bytes(&sp["earlier"]["sealedBack"]), b"other", w, space, earlier));
    assert!(s.epoch_open_back(later, &bytes(&sp["earlier"]["sealedBack"]), &ad, w, space, earlier));
    let blk = &sp["block"];
    let mut body = bytes(&blk["body"]);
    assert!(!s.block_open(earlier, b"another place", &mut body.clone(), &bytes(&blk["nonce"]), &bytes(&blk["tag"])));
    assert!(s.block_open(earlier, &bytes(&blk["place"]), &mut body, &bytes(&blk["nonce"]), &bytes(&blk["tag"])));
    assert_eq!(body, bytes(&blk["plain"]));
    // Sealed here, opened here; sealed back, opened back.
    let mut fresh = b"another block".to_vec();
    let (nonce, tag) = s.block_seal(earlier, b"p", &mut fresh).unwrap();
    assert_ne!(fresh, b"another block");
    assert!(s.block_open(earlier, b"p", &mut fresh, &nonce, &tag));
    assert_eq!(fresh, b"another block");
    let back = s.epoch_seal_back(later, earlier, b"ad").unwrap();
    assert!(s.epoch_open_back(later, &back, b"ad", w, space, earlier));
    // Nothing is sealed here to a box key (0871); a lockbox sealed so before still opens (above).
    assert!(s.lockbox_seal(later, b).is_err());
}

#[test]
fn answers_asks_as_frames() {
    let (s, v) = held();
    let s = Mutex::new(s);
    let device = v["keys"]["device"]["publicKey"].as_str().unwrap();
    let ask = &v["signs"][5];
    let a = answer(&s, &ask_of(op::SIGN, &[b"device", device.as_bytes(), &bytes(&ask["message"])]));
    assert_eq!(a[0], OK);
    assert_eq!(hex(&a[5..]), ask["signature"].as_str().unwrap());
    let refused = answer(&s, &ask_of(op::SIGN, &[b"identity", device.as_bytes(), &bytes(&ask["message"])]));
    assert_eq!(refused[0], REFUSED);
    assert!(String::from_utf8_lossy(&refused[5..]).contains("signs no"));
    let b = v["keys"]["box"]["publicKey"].as_str().unwrap();
    // Sealed to a box key: refused for the host (0871); to an X-Wing key, and not opening, none.
    assert_eq!(answer(&s, &ask_of(op::OPEN, &[b.as_bytes(), &bytes(&v["opens"][1]["sealed"]), b"kuraa-settings-key"]))[0], REFUSED);
    let x = v["keys"]["xwing"]["publicKey"].as_str().unwrap();
    assert_eq!(answer(&s, &ask_of(op::OPEN, &[x.as_bytes(), &bytes(&v["opens"][1]["sealed"]), b"kuraa-settings-key"]))[0], NO);
    // Opened for nothing the host is given: refused.
    assert_eq!(answer(&s, &ask_of(op::OPEN, &[b.as_bytes(), &bytes(&v["opens"][0]["sealed"]), b"kuraa-lockbox"]))[0], REFUSED);
    assert_eq!(answer(&s, &ask_of(op::OPEN, &[b.as_bytes(), &bytes(&v["opens"][0]["sealed"])]))[0], REFUSED);
    // Cut short, or unknown: refused, never a panic.
    assert_eq!(answer(&s, &[op::SIGN, 9, 0, 0])[0], REFUSED);
    assert_eq!(answer(&s, &[200])[0], REFUSED);
    assert_eq!(answer(&s, &[])[0], REFUSED);
}

#[test]
fn holds_a_key_as_the_key_store_keeps_it_and_makes_one_so() {
    let v = vectors();
    let mut s = Signer::new();
    assert_eq!(s.hold_kept(Kind::Sign, v["keys"]["ada"]["secretKey"].as_str().unwrap()).unwrap(), v["keys"]["ada"]["publicKey"].as_str().unwrap());
    assert_eq!(s.hold_kept(Kind::Box, v["keys"]["box"]["secretKey"].as_str().unwrap()).unwrap(), v["keys"]["box"]["publicKey"].as_str().unwrap());
    assert!(s.hold_kept(Kind::Box, "zz").is_err());
    for kind in [Kind::Sign, Kind::Box] {
        let (public, kept) = s.make(kind);
        assert!(s.holds(kind, &public));
        let mut other = Signer::new();
        assert_eq!(other.hold_kept(kind, &kept).unwrap(), public);
    }
}

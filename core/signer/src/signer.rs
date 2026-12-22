// The keys, held, and each ask answered (0743): as the signer inside the host answers them (signerCore.ts,
// InHostSigner), byte for byte where the answer is not random (a signature, what opens), libsodium's constructions made
// by the RustCrypto crates.
use std::collections::{HashMap, HashSet};

use chacha20poly1305::aead::{Aead, AeadInPlace, KeyInit, Payload};
use chacha20poly1305::{Tag, XChaCha20Poly1305, XNonce};
use ed25519_dalek::{Signer as _, SigningKey};
use sha2::{Digest, Sha256};
use x_wing::{Decapsulate, Decapsulator, KeyExport};
use zeroize::Zeroizing;

use crate::acts::Act;
use crate::roles::{open_refusal, refusal};
use crate::signed::Signings;

/// Whose key signs (signerCore.ts, Role): an identity's, or a device's.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Role {
    Identity,
    Device,
}

impl Role {
    pub fn name(self) -> &'static str {
        match self {
            Role::Identity => "identity",
            Role::Device => "device",
        }
    }

    pub fn named(name: &str) -> Option<Role> {
        match name {
            "identity" => Some(Role::Identity),
            "device" => Some(Role::Device),
            _ => None,
        }
    }
}

/// What a key is for: signing (Ed25519), or opening what was sealed to it: an X25519 box key, or an X-Wing one (0755:
/// ML-KEM-768 with X25519, against a quantum computer).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Sign,
    Box,
    Xwing,
}

impl Kind {
    pub fn named(name: &str) -> Option<Kind> {
        match name {
            "sign" => Some(Kind::Sign),
            "box" => Some(Kind::Box),
            "xwing" => Some(Kind::Xwing),
            _ => None,
        }
    }
}

/// An ask the signer will not answer: nothing signed or opened, and said why.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Refused(pub String);

impl std::fmt::Display for Refused {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for Refused {}

/// libsodium's sizes: XChaCha20-Poly1305's nonce, tag and key; a sealed box's overhead (its key and tag).
pub const NONCE: usize = 24;
pub const TAG: usize = 16;
pub const KEY: usize = 32;
pub const SEAL: usize = 48;

/// X-Wing's sizes (0755): its public key, and its ciphertext; `xwing-2`'s overhead (as `xwing-1`'s), the ciphertext, a
/// nonce and a tag.
pub const XWING_PUBLIC: usize = x_wing::ENCAPSULATION_KEY_SIZE;
pub const XWING_CT: usize = x_wing::CIPHERTEXT_SIZE;
pub const XWING_SEAL: usize = XWING_CT + NONCE + TAG;

/// What `xwing-2` binds to what it seals (its associated data, 0802): what it is sealed for, and to whom (the X-Wing
/// public key), as signerCore.ts's xwingAd. A purpose holds no NUL, so the two cannot run together.
fn xwing_ad(purpose: &str, public: &[u8]) -> Option<Vec<u8>> {
    if purpose.is_empty() || purpose.len() > 256 || purpose.contains('\0') {
        return None;
    }
    Some([format!("kuraa-xwing-2\0{purpose}\0").as_bytes(), public].concat())
}

// `xwing-1`'s associated data, a constant: an epoch's lockbox sealed so before 0802 is opened still, into the signer
// alone (lockbox_open); nothing is sealed so, and nothing so is opened for the host (0971). Kept for good (0754): without
// it, the epochs whose lockboxes are sealed so could be read no more.
const XWING_AD_BEFORE: &[u8] = b"kuraa-xwing-1";

/// What an epoch's lockbox is sealed for (0802), as signerCore.ts's lockboxPurpose.
fn lockbox_purpose(epoch: &str) -> String {
    format!("kuraa-lockbox:{epoch}")
}

/// `plain` sealed `xwing-2` to an X-Wing public key for `purpose` (0755, 0802): X-Wing's ciphertext, then a nonce, then
/// `plain` sealed with XChaCha20-Poly1305 under the secret X-Wing gives both ends, bound to the purpose and the key. As
/// signerCore.ts's xwingSeal.
pub fn xwing_seal(public: &[u8], plain: &[u8], purpose: &str) -> Result<Vec<u8>, Refused> {
    let key = x_wing::EncapsulationKey::try_from(public).map_err(|_| Refused("Not sealed: not an X-Wing key.".into()))?;
    let ad = xwing_ad(purpose, public).ok_or_else(|| Refused("Not sealed: not a purpose.".into()))?;
    let randomness = Zeroizing::new(random::<{ x_wing::ENCAPSULATION_RANDOMNESS_SIZE }>());
    let (ct, shared) = key.encapsulate_deterministic(&(*randomness).into());
    let shared = Zeroizing::new(<[u8; KEY]>::from(shared));
    let nonce = random::<NONCE>();
    let sealed = XChaCha20Poly1305::new((&*shared).into())
        .encrypt(XNonce::from_slice(&nonce), Payload { msg: plain, aad: &ad })
        .map_err(|_| Refused("Not sealed.".into()))?;
    Ok([&ct[..], &nonce[..], &sealed].concat())
}

/// What was sealed `xwing-2` for `purpose` to a key (`public`, its public half), opened with it: None where it does not
/// open, or was sealed for another purpose or key. `before`: sealed `xwing-1`, before 0802, opened too (kept for
/// good, above): a lockbox's alone, whose key stays here (the security audit of 2026-12-20, CK-3).
fn xwing_open(key: &x_wing::DecapsulationKey, public: &[u8], sealed: &[u8], purpose: &str, before: bool) -> Option<Vec<u8>> {
    if sealed.len() < XWING_SEAL {
        return None;
    }
    let ad = xwing_ad(purpose, public)?;
    let ct = x_wing::Ciphertext::try_from(&sealed[..XWING_CT]).ok()?;
    let shared = Zeroizing::new(<[u8; KEY]>::from(key.decapsulate(&ct)));
    let aead = XChaCha20Poly1305::new((&*shared).into());
    let nonce = XNonce::from_slice(&sealed[XWING_CT..XWING_CT + NONCE]);
    let msg = &sealed[XWING_CT + NONCE..];
    match aead.decrypt(nonce, Payload { msg, aad: &ad }) {
        Ok(plain) => Some(plain),
        Err(_) if before => aead.decrypt(nonce, Payload { msg, aad: XWING_AD_BEFORE }).ok(),
        Err(_) => None,
    }
}

/// Whether a key (hex) is an X-Wing one: by its length, as no other key is so long.
pub fn is_xwing(key: &str) -> bool {
    key.len() == XWING_PUBLIC * 2
}

pub fn hex(bytes: &[u8]) -> String {
    const DIGITS: &[u8; 16] = b"0123456789abcdef";
    let mut s = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        s.push(DIGITS[(b >> 4) as usize] as char);
        s.push(DIGITS[(b & 15) as usize] as char);
    }
    s
}

pub fn unhex(s: &str) -> Option<Vec<u8>> {
    if s.len() % 2 != 0 {
        return None;
    }
    (0..s.len()).step_by(2).map(|i| u8::from_str_radix(s.get(i..i + 2)?, 16).ok()).collect()
}

pub(crate) fn random<const N: usize>() -> [u8; N] {
    let mut b = [0u8; N];
    getrandom::fill(&mut b).expect("the system's randomness");
    b
}

/// An epoch's name: its key, its workspace and its space, hashed (0073, step 2), so a key opened is told to be the epoch's.
pub fn epoch_id(workspace: &str, space: &str, key: &[u8]) -> String {
    let mut h = Sha256::new();
    h.update(format!("kuraa-space-epoch-id\0{workspace}\0{space}\0").as_bytes());
    h.update(key);
    hex(&h.finalize())
}

/// The keys held: signing keys and box keys by their public half (hex), epochs' keys by the epoch's name. Each is wiped
/// from memory as it is let go of.
#[derive(Default)]
pub struct Signer {
    signing: HashMap<String, SigningKey>,
    boxes: HashMap<String, crypto_box::SecretKey>,
    xwings: HashMap<String, x_wing::DecapsulationKey>,
    epochs: HashMap<String, Zeroizing<[u8; KEY]>>,
    /// What it was asked to sign (step 5).
    signed: Signings,
    /// The identity's keys read for acts the person started, with those acts and when each was confirmed (step 5): such
    /// a key signs only what one of its acts signs, and for at most ACT_LASTS.
    acts: HashMap<String, Vec<(Act, std::time::Instant)>>,
    /// This device's own signing keys, which any act may renew the word of (step 5): those made here for the key store
    /// (`make_stored`), or read from it under their own name (`hold_stored`), and so never in the host's hands. Not a key
    /// the host gave (`adopt`), read from a file the host could write, or that did not match the name it was read by
    /// (0971; the security audit of 2026-12-20, CK-5): the identity vouches for no key of the host's choosing.
    own: HashSet<String>,
}

/// How long an act the person confirmed may sign: the host lets the key go as the act ends, and one that does not
/// still loses it then.
pub const ACT_LASTS: std::time::Duration = std::time::Duration::from_secs(15 * 60);

impl Signer {
    pub fn new() -> Signer {
        Signer::default()
    }

    /// A key given to hold (libsodium's: a signing key's 64 bytes, its seed then its public half; a box key's 32, with
    /// its public half): its public half, hex.
    pub fn adopt(&mut self, kind: Kind, secret: &[u8], public: Option<&[u8]>) -> Result<String, Refused> {
        match kind {
            Kind::Sign => {
                let pair: &[u8; 64] = secret.try_into().map_err(|_| Refused("Not held: an Ed25519 secret key is 64 bytes.".into()))?;
                let key = SigningKey::from_keypair_bytes(pair).map_err(|_| Refused("Not held: an Ed25519 secret key's halves do not match.".into()))?;
                Ok(self.hold_signing(key))
            }
            Kind::Box => {
                let (Ok(secret), Some(Ok(public))) = (<[u8; 32]>::try_from(secret), public.map(<[u8; 32]>::try_from)) else {
                    return Err(Refused("Not held: a box key is 32 bytes, with its public half.".into()));
                };
                let key = crypto_box::SecretKey::from(secret);
                if key.public_key().as_bytes() != &public {
                    return Err(Refused("Not held: a box key's halves do not match.".into()));
                }
                Ok(self.hold_box(key))
            }
            Kind::Xwing => {
                let Ok(seed) = <[u8; 32]>::try_from(secret) else {
                    return Err(Refused("Not held: an X-Wing key is a seed of 32 bytes.".into()));
                };
                let key = x_wing::DecapsulationKey::from(seed);
                if public.is_some_and(|p| p != &key.encapsulation_key().to_bytes()[..]) {
                    return Err(Refused("Not held: an X-Wing key's halves do not match.".into()));
                }
                Ok(self.hold_xwing(key))
            }
        }
    }

    /// A key held from its secret as the key store keeps it (hex: a signing key's 64 bytes, its seed then its public
    /// half; a box key's 32): its public half, hex.
    pub fn hold_kept(&mut self, kind: Kind, secret: &str) -> Result<String, Refused> {
        let bytes = Zeroizing::new(unhex(secret).ok_or_else(|| Refused("Not held: the key kept is not hex.".into()))?);
        match kind {
            Kind::Sign => self.adopt(Kind::Sign, &bytes, None),
            Kind::Box => {
                let secret: [u8; 32] = bytes.as_slice().try_into().map_err(|_| Refused("Not held: a box key is 32 bytes.".into()))?;
                Ok(self.hold_box(crypto_box::SecretKey::from(secret)))
            }
            Kind::Xwing => self.adopt(Kind::Xwing, &bytes, None),
        }
    }

    /// A new key made and held: its public half, hex, and its secret as the key store keeps it (hold_kept's).
    pub fn make(&mut self, kind: Kind) -> (String, Zeroizing<String>) {
        let seed = Zeroizing::new(random::<32>());
        match kind {
            Kind::Sign => {
                let key = SigningKey::from_bytes(&seed);
                let kept = Zeroizing::new(hex(&key.to_keypair_bytes()));
                (self.hold_signing(key), kept)
            }
            Kind::Box => {
                let kept = Zeroizing::new(hex(&seed[..]));
                (self.hold_box(crypto_box::SecretKey::from(*seed)), kept)
            }
            Kind::Xwing => {
                let kept = Zeroizing::new(hex(&seed[..]));
                (self.hold_xwing(x_wing::DecapsulationKey::from(*seed)), kept)
            }
        }
    }

    /// A new key made for the key store and held, counted this device's own (a signing key): as `make`. Its secret goes
    /// to the store alone, never to the host.
    pub fn make_stored(&mut self, kind: Kind) -> (String, Zeroizing<String>) {
        let (public, kept) = self.make(kind);
        if kind == Kind::Sign {
            self.own.insert(public.clone());
        }
        (public, kept)
    }

    /// The key kept as `secret` (hold_kept's form) under the name of `public`, held where it is that key: whether it is.
    /// Where it is another, or none, nothing is held, and a key held before is held as it was.
    pub fn hold_matching(&mut self, kind: Kind, secret: &str, public: &str) -> bool {
        let mut read = Signer::new();
        if read.hold_kept(kind, secret).ok().as_deref() != Some(public) {
            return false;
        }
        match kind {
            Kind::Sign => {
                if let Some(key) = read.signing.remove(public) {
                    self.hold_signing(key);
                }
            }
            Kind::Box => {
                if let Some(key) = read.boxes.remove(public) {
                    self.hold_box(key);
                }
            }
            Kind::Xwing => {
                if let Some(key) = read.xwings.remove(public) {
                    self.hold_xwing(key);
                }
            }
        }
        true
    }

    /// The key the key store keeps under the name of `public` (`signing/<public>`: only `make_stored` puts one there),
    /// held where it is that key, and counted this device's own (a signing key): whether it is.
    pub fn hold_stored(&mut self, kind: Kind, secret: &str, public: &str) -> bool {
        let held = self.hold_matching(kind, secret, public);
        if held && kind == Kind::Sign {
            self.own.insert(public.to_string());
        }
        held
    }

    /// A signing key held (read or made here): its public half, hex.
    pub fn hold_signing(&mut self, key: SigningKey) -> String {
        let name = hex(key.verifying_key().as_bytes());
        self.signing.entry(name.clone()).or_insert(key);
        name
    }

    /// A box key held (read or made here): its public half, hex.
    pub fn hold_box(&mut self, key: crypto_box::SecretKey) -> String {
        let name = hex(key.public_key().as_bytes());
        self.boxes.entry(name.clone()).or_insert(key);
        name
    }

    /// An X-Wing key held (read or made here): its public half, hex.
    pub fn hold_xwing(&mut self, key: x_wing::DecapsulationKey) -> String {
        let name = hex(&key.encapsulation_key().to_bytes());
        self.xwings.entry(name.clone()).or_insert(key);
        name
    }

    /// Whether a key is held.
    pub fn holds(&self, kind: Kind, key: &str) -> bool {
        match kind {
            Kind::Sign => self.signing.contains_key(key),
            Kind::Box => self.boxes.contains_key(key),
            Kind::Xwing => self.xwings.contains_key(key),
        }
    }

    pub fn forget(&mut self, kind: Kind, key: &str) {
        match kind {
            Kind::Sign => {
                self.acts.remove(key);
                self.own.remove(key);
                self.signing.remove(key);
            }
            Kind::Box => {
                self.boxes.remove(key);
            }
            Kind::Xwing => {
                self.xwings.remove(key);
            }
        }
    }

    /// `message` signed by a key in a role, once read.
    pub fn sign(&mut self, role: Role, key: &str, message: &[u8]) -> Result<[u8; 64], Refused> {
        // An act's key, held past what any act may last: let go of.
        if self.acts.get(key).is_some_and(|acts| acts.iter().all(|(_, at)| at.elapsed() > ACT_LASTS)) {
            self.forget(Kind::Sign, key);
        }
        let refused = match self.signing.get(key) {
            None => Some(format!("no key {}… is held here", key.get(..8).unwrap_or(key))),
            Some(_) => refusal(role, message, key).or_else(|| self.act_refusal(key, message)),
        };
        self.signed.add(role, message, key, refused.as_deref());
        if let Some(refused) = refused {
            return Err(Refused(format!("Not signed: {refused}.")));
        }
        Ok(self.signing[key].sign(message).to_bytes())
    }

    /// Why an act's key may not sign `message`: none of the acts it was read for signs it (none where it was read for none).
    fn act_refusal(&self, key: &str, message: &[u8]) -> Option<String> {
        let acts = self.acts.get(key)?;
        let own = |k: &str| self.own.contains(k) && self.signing.contains_key(k) && !self.acts.contains_key(k);
        let live: Vec<&Act> = acts.iter().filter(|(_, at)| at.elapsed() <= ACT_LASTS).map(|(a, _)| a).collect();
        if live.iter().any(|a| a.permits(message, &own)) {
            return None;
        }
        let said = live.first().map(|a| a.words()).unwrap_or_default();
        Some(format!("your identity's key was read to {said}, which signs no such message"))
    }

    /// The identity's key, kept as the key store keeps it (hex), held for an act the person has just confirmed: whether
    /// it is `public`'s (held then, for that act alone, beside any other it is held for).
    pub fn hold_for_act(&mut self, secret: &str, public: &str, act: Act) -> bool {
        // Another key, or none: nothing held, and a key held before (this device's own, say) held as it was.
        if !self.hold_matching(Kind::Sign, secret, public) {
            return false;
        }
        self.own.remove(public);
        self.acts.entry(public.to_string()).or_default().push((act, std::time::Instant::now()));
        true
    }

    /// What it was asked to sign since it started (signed.rs).
    pub fn signed(&self) -> serde_json::Value {
        self.signed.json()
    }

    /// What was sealed to an X-Wing key for `purpose`, opened for the host: None where it does not open. Sealed `xwing-2`
    /// for that purpose (0802) alone: `xwing-1` binds none, so an epoch's lockbox sealed so would open here as whatever
    /// the host asked for (0971). Refused for a purpose not among `opens`, and for a box key: an
    /// X25519 box binds no purpose, so a lockbox sealed so would open as whatever the host asked for (0871).
    pub fn open(&self, box_key: &str, sealed: &[u8], purpose: &str) -> Result<Option<Vec<u8>>, Refused> {
        if let Some(why) = open_refusal(purpose) {
            return Err(Refused(format!("Not opened: {why}.")));
        }
        if !is_xwing(box_key) {
            return Err(Refused("Not opened: nothing sealed to a box key is opened for the host (0871).".into()));
        }
        Ok(self.opened(box_key, sealed, purpose, false))
    }

    /// What was sealed to a key for `purpose`, opened here: for the host (open), or to be held (a lockbox's, which alone
    /// opens `xwing-1` too: `before`).
    fn opened(&self, box_key: &str, sealed: &[u8], purpose: &str, before: bool) -> Option<Vec<u8>> {
        if is_xwing(box_key) {
            return xwing_open(self.xwings.get(box_key)?, &unhex(box_key)?, sealed, purpose, before);
        }
        let key = self.boxes.get(box_key)?;
        if sealed.len() < SEAL {
            return None;
        }
        key.unseal(sealed).ok()
    }

    /// A new epoch's key for a space, made and held here: its name.
    pub fn epoch_make(&mut self, workspace: &str, space: &str) -> String {
        let key = Zeroizing::new(random::<KEY>());
        let id = epoch_id(workspace, space, &key[..]);
        self.epochs.insert(id.clone(), key);
        id
    }

    fn epoch(&self, id: &str) -> Result<&[u8; KEY], Refused> {
        self.epochs.get(id).map(|k| &**k).ok_or_else(|| Refused(format!("No key held here for epoch {}….", id.get(..8).unwrap_or(id))))
    }

    /// An earlier epoch's key sealed by a later one's, with `ad` bound to it: a nonce, then the sealed key.
    pub fn epoch_seal_back(&self, later: &str, earlier: &str, ad: &[u8]) -> Result<Vec<u8>, Refused> {
        let key = self.epoch(later)?;
        let back = self.epoch(earlier)?;
        let nonce = random::<NONCE>();
        let sealed = XChaCha20Poly1305::new(key.into())
            .encrypt(XNonce::from_slice(&nonce), Payload { msg: back, aad: ad })
            .map_err(|_| Refused("Not sealed.".into()))?;
        Ok([&nonce[..], &sealed].concat())
    }

    /// An earlier epoch's key opened from what a later one's sealed, held where it is that epoch's.
    pub fn epoch_open_back(&mut self, later: &str, sealed_back: &[u8], ad: &[u8], workspace: &str, space: &str, earlier: &str) -> bool {
        let Some(key) = self.epochs.get(later) else { return false };
        if sealed_back.len() != NONCE + KEY + TAG {
            return false;
        }
        let Ok(opened) = XChaCha20Poly1305::new((&**key).into()).decrypt(XNonce::from_slice(&sealed_back[..NONCE]), Payload { msg: &sealed_back[NONCE..], aad: ad }) else {
            return false;
        };
        let opened = Zeroizing::new(opened);
        self.held(workspace, space, earlier, &opened)
    }

    /// An epoch's key sealed for an X-Wing key (hex), `xwing-2`, for that epoch (0802). Refused for a box key (0871): a
    /// device or backup key that names no X-Wing key is sealed nothing. One sealed so before still opens (lockbox_open).
    pub fn lockbox_seal(&self, epoch: &str, for_key: &str) -> Result<Vec<u8>, Refused> {
        let key = self.epoch(epoch)?;
        if !is_xwing(for_key) {
            return Err(Refused("Not sealed: nothing is sealed to a box key, only to an X-Wing key (0871).".into()));
        }
        let public = unhex(for_key).ok_or_else(|| Refused("Not sealed: the key is not hex.".into()))?;
        xwing_seal(&public, &key[..], &lockbox_purpose(epoch))
    }

    /// An epoch's key opened from a lockbox with an X-Wing key, or a box key's from before 0871, held where it is that
    /// epoch's: the key stays here, whatever the box binds.
    pub fn lockbox_open(&mut self, box_key: &str, sealed: &[u8], workspace: &str, space: &str, epoch: &str) -> bool {
        if sealed.len() != KEY + if is_xwing(box_key) { XWING_SEAL } else { SEAL } {
            return false;
        }
        match self.opened(box_key, sealed, &lockbox_purpose(epoch), true) {
            Some(opened) => {
                let opened = Zeroizing::new(opened);
                self.held(workspace, space, epoch, &opened)
            }
            None => false,
        }
    }

    /// A key opened, held where it is the epoch's it was said to be.
    fn held(&mut self, workspace: &str, space: &str, epoch: &str, key: &[u8]) -> bool {
        let Ok(key) = <[u8; KEY]>::try_from(key) else { return false };
        if epoch_id(workspace, space, &key) != epoch {
            return false;
        }
        self.epochs.insert(epoch.to_string(), Zeroizing::new(key));
        true
    }

    /// A pack block's body sealed in place by an epoch's key, bound to its place: its nonce and tag.
    pub fn block_seal(&self, epoch: &str, place: &[u8], body: &mut [u8]) -> Result<([u8; NONCE], [u8; TAG]), Refused> {
        let key = self.epoch(epoch)?;
        let nonce = random::<NONCE>();
        let tag = XChaCha20Poly1305::new(key.into())
            .encrypt_in_place_detached(XNonce::from_slice(&nonce), place, body)
            .map_err(|_| Refused("Not sealed.".into()))?;
        Ok((nonce, tag.into()))
    }

    /// A pack block's body opened in place: false where it does not open (the body then left as it was).
    pub fn block_open(&self, epoch: &str, place: &[u8], body: &mut [u8], nonce: &[u8], tag: &[u8]) -> bool {
        let Some(key) = self.epochs.get(epoch) else { return false };
        if nonce.len() != NONCE || tag.len() != TAG {
            return false;
        }
        XChaCha20Poly1305::new((&**key).into())
            .decrypt_in_place_detached(XNonce::from_slice(nonce), place, body, Tag::from_slice(tag))
            .is_ok()
    }
}

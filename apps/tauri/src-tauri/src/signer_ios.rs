// The iPhone's signer (0743, step 4): the desktop app's (core/signer), in the app, holding this device's signing and box
// keys and the identity's for an act you start, apart from the host, which runs in a Bare worklet, a thread of the app's,
// and asks it over a channel of two pipes (KURAA_SIGNER_FDS) as a computer's host does. The Swift (apps/ios/plugin:
// Host.swift, Platform.swift) asks for that channel as it starts the host, and reads the keys from the Keychain into the
// signer, or has it make them (the host's `keyStore.hold`, `make`, `unlockHold`), by the C functions here
// (apps/ios/plugin/ios/Sources/KuraaSignerC/include/kuraa_signer.h). The host never reads a secret of theirs.
use std::os::fd::IntoRawFd;
use std::slice;
use std::sync::{Arc, Mutex, OnceLock};

use kuraa_signer::channel::Channel;
use kuraa_signer::{Act, Kind, Signer};

/// The app's signer: the keys held for as long as the app runs (the host started again asks the same one).
fn signer() -> Arc<Mutex<Signer>> {
    static SIGNER: OnceLock<Arc<Mutex<Signer>>> = OnceLock::new();
    SIGNER.get_or_init(|| Arc::new(Mutex::new(Signer::new()))).clone()
}

fn kind_of(k: i32) -> Option<Kind> {
    match k {
        0 => Some(Kind::Sign),
        1 => Some(Kind::Box),
        _ => None,
    }
}

/// `len` bytes at `at` as text, or none.
unsafe fn text<'a>(at: *const u8, len: usize) -> Option<&'a str> {
    if at.is_null() {
        return None;
    }
    std::str::from_utf8(unsafe { slice::from_raw_parts(at, len) }).ok()
}

/// A channel for the host about to be started: its fds put at `fds[0]` (its answers, to read) and `fds[1]` (its asks,
/// to write), to give it and to close once it is gone (the thread answering them then ends). 0, or -1 where none was
/// made.
#[no_mangle]
pub extern "C" fn kuraa_signer_channel(fds: *mut i32) -> i32 {
    if fds.is_null() {
        return -1;
    }
    match Channel::within(signer()) {
        Ok((answers, asks)) => {
            unsafe {
                *fds = answers.into_raw_fd();
                *fds.add(1) = asks.into_raw_fd();
            }
            0
        }
        Err(e) => {
            eprintln!("[signer] no channel for the host: {e}");
            -1
        }
    }
}

/// The key kept in the Keychain (its secret, hex, `secret_len` bytes) held, where it is the one `public` (hex,
/// `public_len` bytes) names, of `kind` (0: signing, 1: box): 1 held, 0 not (another key's, or not a key).
#[no_mangle]
pub extern "C" fn kuraa_signer_hold(kind: i32, secret: *const u8, secret_len: usize, public: *const u8, public_len: usize) -> i32 {
    let (Some(kind), Some(secret), Some(public)) = (kind_of(kind), unsafe { text(secret, secret_len) }, unsafe { text(public, public_len) }) else {
        return 0;
    };
    let s = signer();
    let mut s = s.lock().unwrap_or_else(|e| e.into_inner());
    match s.hold_kept(kind, secret) {
        Ok(key) if key == public => 1,
        Ok(key) => {
            s.forget(kind, &key);
            0
        }
        Err(_) => 0,
    }
}

/// A new key of `kind` made and held: its public half (hex, 64 bytes) put at `public`, the secret to keep in the Keychain
/// (hex) at `kept`, of at most `cap` bytes; that secret's length, or -1. The Swift lets it go (kuraa_signer_forget) where
/// the Keychain does not keep it.
#[no_mangle]
pub extern "C" fn kuraa_signer_make(kind: i32, public: *mut u8, kept: *mut u8, cap: usize) -> isize {
    let Some(kind) = kind_of(kind) else { return -1 };
    if public.is_null() || kept.is_null() {
        return -1;
    }
    let s = signer();
    let mut s = s.lock().unwrap_or_else(|e| e.into_inner());
    let (key, secret) = s.make(kind);
    if key.len() != 64 || secret.len() > cap {
        s.forget(kind, &key);
        return -1;
    }
    unsafe {
        std::ptr::copy_nonoverlapping(key.as_ptr(), public, 64);
        std::ptr::copy_nonoverlapping(secret.as_ptr(), kept, secret.len());
    }
    secret.len() as isize
}

/// What the dialog says of an act the host declared (JSON, `act_len` bytes; step 5): its words put at `out`, of at most
/// `cap` bytes; their length, or -1 where it is not an act (or they do not fit).
#[no_mangle]
pub extern "C" fn kuraa_signer_act_words(act: *const u8, act_len: usize, out: *mut u8, cap: usize) -> isize {
    let Some(act) = (unsafe { text(act, act_len) }).and_then(|a| Act::parse(a).ok()) else { return -1 };
    let words = act.words();
    if out.is_null() || words.len() > cap {
        return -1;
    }
    unsafe { std::ptr::copy_nonoverlapping(words.as_ptr(), out, words.len()) };
    words.len() as isize
}

/// The identity's key kept in the Keychain (its secret, hex) held for the act declared (JSON), once the person confirmed
/// it: 1 held, for that act alone, where it is `public`'s; 0 not.
#[no_mangle]
pub extern "C" fn kuraa_signer_hold_for_act(secret: *const u8, secret_len: usize, public: *const u8, public_len: usize, act: *const u8, act_len: usize) -> i32 {
    let (Some(secret), Some(public), Some(act)) = (unsafe { text(secret, secret_len) }, unsafe { text(public, public_len) }, unsafe { text(act, act_len) }) else {
        return 0;
    };
    let Ok(act) = Act::parse(act) else { return 0 };
    i32::from(signer().lock().unwrap_or_else(|e| e.into_inner()).hold_for_act(secret, public, act))
}

/// The key `public` (hex, 64 bytes) names let go of.
#[no_mangle]
pub extern "C" fn kuraa_signer_forget(kind: i32, public: *const u8) {
    if let (Some(kind), Some(public)) = (kind_of(kind), unsafe { text(public, 64) }) {
        signer().lock().unwrap_or_else(|e| e.into_inner()).forget(kind, public);
    }
}

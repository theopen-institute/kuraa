// The person's presence (decision 0578): before the app gives its host your identity's key from the system's key store
// (keystore.rs, `unlock`), it asks that it is you, the system's own dialog saying what Kuraa is trying to do. On a Mac,
// LocalAuthentication's device-owner check (Touch ID, else the Mac's password); on Windows, Windows Hello
// (UserConsentVerifier, over Kuraa's window). Where the device has no way to ask (a Mac with no password, Windows Hello
// not set up, Linux, which has no such check), the key is given as before, without asking.
//
// A check in the app, not bound to the Keychain item itself: the item is in the login keychain (the keyring crate's),
// where an access control of user presence does not apply; the data protection keychain, where it does, needs a
// keychain-access-groups entitlement and, for an app signed with a Developer ID, a provisioning profile (0578 says what
// that would take). What it stops: any program of the person's asking the running host, over its local API, to act as
// their identity without them knowing.

/// What the person said, asked.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Presence {
    /// It is them.
    Confirmed,
    /// They cancelled, or the check failed: nothing is given.
    Declined,
    /// The device has no way to ask: given as before.
    Unavailable,
}

/// The reason as the system's dialog says it: one line, bounded (the host's words, "add Ada's iPhone to your devices").
pub fn reason_of(said: &str) -> String {
    let line: String = said.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut out: String = line.chars().take(150).collect();
    if out.is_empty() {
        out = "use your identity".into();
    }
    out
}

/// Ask that it is the person, the dialog saying `reason`; blocking until they answer.
#[cfg(target_os = "macos")]
pub fn ask(reason: &str) -> Presence {
    use block2::RcBlock;
    use objc2::runtime::Bool;
    use objc2_foundation::{NSError, NSString};
    use objc2_local_authentication::{LAContext, LAPolicy};
    let context = unsafe { LAContext::new() };
    let policy = LAPolicy::DeviceOwnerAuthentication;
    // No password set (nor Touch ID): the device cannot ask.
    if unsafe { context.canEvaluatePolicy_error(policy) }.is_err() {
        return Presence::Unavailable;
    }
    let (tx, rx) = std::sync::mpsc::channel();
    let reply = RcBlock::new(move |ok: Bool, _error: *mut NSError| {
        let _ = tx.send(ok.as_bool());
    });
    // The dialog finishes the sentence "Kuraa is trying to …".
    unsafe { context.evaluatePolicy_localizedReason_reply(policy, &NSString::from_str(&reason_of(reason)), &reply) };
    match rx.recv() {
        Ok(true) => Presence::Confirmed,
        _ => Presence::Declined,
    }
}

/// Ask that it is the person, the dialog saying `reason`, over the window in front (Kuraa's: the person just acted in
/// it); blocking until they answer.
#[cfg(windows)]
pub fn ask(reason: &str) -> Presence {
    use windows::core::{factory, HSTRING};
    use windows::Security::Credentials::UI::{UserConsentVerificationResult, UserConsentVerifier, UserConsentVerifierAvailability};
    use windows::Win32::System::WinRT::IUserConsentVerifierInterop;
    use windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow;
    use windows_future::IAsyncOperation;
    let available = UserConsentVerifier::CheckAvailabilityAsync().and_then(|op| op.join());
    if !matches!(available, Ok(UserConsentVerifierAvailability::Available)) {
        return Presence::Unavailable;
    }
    let message = HSTRING::from(reason_of(reason));
    let front = unsafe { GetForegroundWindow() };
    let asked: windows::core::Result<IAsyncOperation<UserConsentVerificationResult>> = if front.is_invalid() {
        UserConsentVerifier::RequestVerificationAsync(&message)
    } else {
        factory::<UserConsentVerifier, IUserConsentVerifierInterop>().and_then(|interop| unsafe { interop.RequestVerificationForWindowAsync(front, &message) })
    };
    match asked.and_then(|op| op.join()) {
        Ok(UserConsentVerificationResult::Verified) => Presence::Confirmed,
        _ => Presence::Declined,
    }
}

/// Linux has no such check (nor any other system the app is built for): given as before.
#[cfg(not(any(target_os = "macos", windows)))]
pub fn ask(_reason: &str) -> Presence {
    Presence::Unavailable
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_reason_is_one_bounded_line() {
        assert_eq!(reason_of("add Ada’s\niPhone   to your devices"), "add Ada’s iPhone to your devices");
        assert_eq!(reason_of("  "), "use your identity");
        assert_eq!(reason_of(&"x".repeat(500)).chars().count(), 150);
    }
}

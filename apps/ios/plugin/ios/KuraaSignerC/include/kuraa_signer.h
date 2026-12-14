// The app's signer (decision 0743, step 4), as the Swift asks it: the C functions of the kuraa crate
// (apps/tauri/src-tauri/src/signer_ios.rs), linked into the same app. Keys are named by their public halves, hex; a
// kind is 0 for a signing key, 1 for a box key.
#ifndef KURAA_SIGNER_H
#define KURAA_SIGNER_H

#include <stddef.h>
#include <stdint.h>

/// A channel for the host about to be started: its answers' fd at fds[0], its asks' at fds[1]; 0, or -1.
int32_t kuraa_signer_channel(int32_t *fds);

/// A key kept in the Keychain (its secret, hex) held, where it is public's: 1 held, 0 not.
int32_t kuraa_signer_hold(int32_t kind, const uint8_t *secret, size_t secret_len, const uint8_t *public_key, size_t public_len);

/// A new key made and held: its public half (64 bytes) at public_key, its secret to keep (hex) at kept, of at most cap
/// bytes; that secret's length, or -1.
intptr_t kuraa_signer_make(int32_t kind, uint8_t *public_key, uint8_t *kept, size_t cap);

/// The key public_key (64 bytes) names let go of.
void kuraa_signer_forget(int32_t kind, const uint8_t *public_key);

#endif

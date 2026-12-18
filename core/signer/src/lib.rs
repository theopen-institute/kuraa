// Kuraa's signer (decision 0743): every secret key the host would otherwise read, held here, apart from it, and each ask
// read before it is answered. The host asks by a key's public half (a space's epoch key by the epoch's name) and never
// gets a secret back. The same asks as the signer inside the host (core/host/src/signerCore.ts), checked against it
// by shared test vectors (dev/tests/fixtures/signer/vectors.json); the same rules of what each role's key signs
// (core/host/src/signerRoles.json).
//
// `signer` holds the keys and answers; `wire`, the asks as the host sends them, one frame each, over a channel it blocks
// on (Hypercore seals a block without waiting, so each ask is answered at once); `channel`, that channel, given to the
// host as it starts.
pub mod acts;
pub mod channel;
pub mod files;
pub mod roles;
pub mod serve;
pub mod signed;
pub mod signer;
pub mod wire;

pub use acts::Act;
pub use signer::{Kind, Refused, Role, Signer};

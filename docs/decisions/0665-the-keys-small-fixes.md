---
status: done
area: people
changes: [0121, 0440]
---
# 0665 · The keys' small fixes

> Amends [0121](0121-server-review.md)'s link signature (what an invite link's maker signs) and
> [0440](0440-credentials-on-all-your-computers-by-default.md)'s credentials taken out of your other computers; follows the review
> of the keys of 2026-12-12 ([0654](0654-a-link-shown-from-the-device-that-holds-it.md),
> [0655](0655-the-settings-key-said-by-your-computers.md), [0659](0659-links-after-a-removal.md),
> [0660](0660-the-settings-key-kept.md), [0661](0661-what-a-seat-writes-said-by-your-computers.md)).

**Status: the review's low findings, fixed at the owner's word ("start the small fixes"); built.**

## What is decided

1. **A fork's link signs the workspace it came from.** An invite link says which workspace its own was forked from
   (`forkedFrom`), and the device joining takes that as its own: it fetches from that workspace's devices as from
   related ones. It was not signed, so a link changed on its way could make the device joining take another workspace
   for its fork's. Now its maker signs it with the rest (`fork:<workspace>@<commit>`), where there is one. A link of a
   workspace that is no fork signs as before; a fork's link made before this is refused as not its maker's: make a new
   one.
2. **A credential is taken out of your other computers only where this one is sure it has none.** Removing a credential
   here takes it out of your settings' store, and so off every computer of yours. Whether it is still here was read as
   it is read to be shown: a key store that did not answer (a phone's, still locked; a host not given the store) read as
   none. Now, before taking it out everywhere, it is read surely (`readSure`): a store that fails is said, and the
   credential left on your other computers.
3. **A key file is made as every file the host writes whole is** (`writeAtomic`, exclusive): flushed before it is given
   its name, and its folder after, so a power cut leaves neither an empty key nor none. `createOnly` had its own way,
   which did not make the folder's names last.
4. **One way to write and read the lines** one computer hands another (`kuraa-id:`, `kuraa-recovery:`, `kuraa-device:`,
   `kuraa-move:`, `kuraa-server:`): `peers/lines.ts`. What each carries is as it was. An invite link keeps its own form;
   the browser reads a recovery key's line by itself, having no Buffer.

## Not done

Two of the review's findings are not what they seemed:

- **A server's pairing words honoured from a device of yours** that does not keep your identity. The header of
  `serverAdd.ts` says changing a server's owner or admins needs the identity, and the words may make you its owner. But
  the words are the server's own, given by whoever runs it, and [0473](0473-the-second-identity-review.md) step 5 lists
  honouring them among what a device's word does, so that a phone adds a server with nothing pasted. A device removed
  from yours is refused, as before. *Decided against: the words are the server's own, honoured by a device's word as 0473 says.*
- **A new device added by words takes whichever identity answers**, so someone who overheard the words and typed them
  first would have it. It says at once whose it is (*Signed in as …*), so this is seen and undone by signing out. *Decided against: it says at once whose it is, and signing out undoes it.*

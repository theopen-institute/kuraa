---
status: done
area: people
changes: [0727, 0730]
---
# 0732 · This device, added before, signs in again

> Changes [0727](0727-devices-of-before-removed-and-added-again.md), which left out the device you are on, and
> [0730](0730-join-again-from-people.md)'s message for a workspace waiting for its owner.

**Status: the owner's, 2026-12-13: "fix all three". Built.**

## Why

The owner's test person, made on one computer the day before statements
([0702](0702-one-holder-and-devices.md) step 3d), with its identity kept by a server
([0611](0611-server-held-identities.md)), found that computer told it *was removed from your workspaces on another of
your devices*, when there was no other device and nothing had removed it. Since
[0712](0712-the-break-one-set-of-rules-from-a-fresh-start.md) step 5 a key is a device of its person's only by a
statement; this computer's own was vouched for the old way, so its key counted as cut, which the app reads as removed.
**Sign in again** asked for words typed on the device holding the identity, or the recovery key: a server-held identity
has neither here, so there was no way back. Its workspace, made before 0712 and waiting for its owner to begin it again,
told that owner to *ask them for a new invite link, then choose Join again*, with no Join again shown.

## Decided

- **Added before, not removed.** A device whose key is cut only because it was vouched for before statements (still
  its person's by those vouches; no revocation) says so: *This device was added before Kuraa 0.29, so your workspaces
  no longer count it as yours*, in Settings › You (`addedBefore` in the person's info) and in each workspace's People
  (`addedBefore` in its peers info: `Identity.addedBefore`). A revoked key is never called that.
- **Signing in again where your identity is.** In Settings › You:
  - **kept by a server**: *Sign in again with your passkey…* opens that server's sign-in, as for a new device, but only
    as the identity kept here (another account approved by mistake is refused, nothing kept): a new key, stated by the
    server, and every copy starts again. For a device added before, or one removed.
  - **kept on this device**, added before: *Sign in again* asks for your presence and states this device's own key
    (`POST /api/person/again/here`: vouchOwn), every copy starting again. A key kept in a file renews by itself already.
  - **kept on another device of yours**: as before, the words or the recovery key.
- **The waiting message says what to do.** Waiting for its owner, who is you on a device that signs in again first:
  *Sign in again first: then you, its owner, can begin it again here*. *Choose Join again* only where Join again is
  shown; elsewhere the link alone.

## Built

`Identity.addedBefore` (identity.ts), the peers and person info (peers.ts, person.ts), `POST /api/person/again/here`
(http.ts) and `again` on the account sign-in (account-routes.ts); YourKeys.vue, ServerAccount.vue, DevicesSection.vue and
their strings; the wiki's *Working together*; tests in peers-review.test.ts.

## Not decided

- Whether the server-held sign-in again should ask the server by the identity (an ask naming the person), so that the
  wrong account is never offered on its page, rather than refused after.

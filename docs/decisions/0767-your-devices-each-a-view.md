---
status: done
area: people
changes: [0433, 0454, 0611, 0743]
---
# 0767 · Your devices each a view, and one Move your identity…

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0772](0772-your-identity-says-where-it-is-kept.md), [0876](0876-the-invite-and-move-pages-say-less.md) and [1093](1093-a-device-removed-where-it-can-be.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-14); built.**

## Why

Settings › You ended in *Keys*, folded: this device's signing key, your identity's, and each device's, by their first
digits. Asked what use it was, none could be named for the person reading Settings: nothing in Kuraa asks them to read
or compare a key. The devices card also held, beside Add a device…, *Move your identity…*, *What this device signed…*
and *Move your identity to a server account…*, links about your identity and this device that were not about your
devices as a list. And under Your identity, once the recovery key was saved, a line said so at all times. The owner:
*"Let's give the device section in You a submenu, like we do for people in workspaces and servers here. The device key
glimpses can go there. 'what this device signed' should go in there too. The identity key glimpse can go in a (?) in
that section. Also, move the 'Move your identity' from the device section down here. Move the 'Move your identity to a
server account' too, and merge those two together."* And of the recovery key's line: *"This all seems unnecessary
too. Put the details about the recovery key into the new identity (?) as well."*

## Decision

1. **Each of your devices a view of its own**, opened from its row, as a person in a workspace's People and a server in
   Your servers are: the row says what is worth a glance (this device, keeps your identity, when it was last seen,
   *added before 0.29*) and opens the view. The view says the same, with its signing key's first digits beside its
   name (in full when pointed at), the browsers signing in through a server device each with its key and **Remove…**,
   the device's own **Remove…**, and, for this device, **What this device signed** (0743) as a card under that heading.
   Built.
2. **Keys, folded, removed.** Each device's key is in its view; your identity's key, its first digits, in the (?)
   beside *Signed in as … on …*. Built.
3. **Your recovery key, once saved, said in that (?)**, not in a line of its own. While it is on this device only, or
   missing, it is still said under Your identity, as a warning with what to do (0760). Built.
4. **One Move your identity…, under Your identity**, before Recovery options…. Where this device keeps your identity, it
   asks where it goes, as Add a device… asks where you will use Kuraa: another computer or phone of yours (the four
   words, 0454) or an account on a server (0611). Where another device of yours keeps it, the same link reads *Keep your
   identity on this device…* (the words shown here); where a server keeps it, *Keep your identity on this device
   instead…* takes it back, as before. Built.

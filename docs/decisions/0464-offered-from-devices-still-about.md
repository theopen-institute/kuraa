---
status: done
area: sync
changes: [0332, 0376]
---
# 0464 · Your workspaces offered from the devices still about, said as a copy from them

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0496](0496-yours-offered-by-name.md), [0935](0935-settings-written-less-and-held-work-waits-for-nothing.md), [1088](1088-settings-written-as-something-changes.md) and [1109](1109-ten-more-open-questions-answered.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-07); built.** It changes
[0376](0376-your-workspaces-on-all-your-computers.md) (your workspaces offered on your other computers) and
[0332](0332-a-device-named-by-its-person.md) (a device named by its person).

A report from a person's iPhone: the workspace menu offered *Open “IPQ” here… (on iphone and Mateo’s Mac)*, and
they answered *"It definitely not on Mateo’s iPhone… I want it on Mateo’s iPhone…"*. Three things met:

1. **"iphone" was another device, not this one.** The menu offers only what this device does not hold, so the
   "iphone" listed had another key: most likely Kuraa on the same phone before it was deleted and installed again
   (or another build), which keeps its own keys. Nothing took it off: a holder is written and taken off by the
   device itself only (0376), so a device that is gone stays listed for ever, and, as it had written itself there
   latest, a copy tried it first.
2. **It was called "iphone".** Unnamed (from before 0332, or the name not given), a device took the system's name,
   slugged: the iOS app gives `UIDevice.current.name`, which is just "iPhone" without Apple's entitlement (0332
   chose not to ask for it), and it became "iphone".
3. **"here… (on …)" read as "it is on this one".** The person read the list of devices as where the workspace is
   now, the phone in their hand among them.

## Decided

### Holders say which computer they are, and say so daily

A holder (`holder:<workspace>/<device key>` in your settings' store, sealed) now says, beside its name, its
computer's signing key (`signer`): the same in each workspace the computer holds, and the key Settings › You
lists and removes (0433). Each computer writes its holders again once a day while it is on
(`HOLDER_REFRESH_MS`, in the one change `noting` already makes), so a holder's time in the store says when it was
last heard from. A holder from an earlier release has no `signer` until its computer runs this one, which writes
it at once.

### Offered from the devices still about

What a workspace is offered and copied from (`holdersOf`, for both the list and the copy's order), given what
this computer knows of your computers (`ComputersKnown`, from the hub: this computer's signing key, the keys your
identity removed, here or as any workspace here says, and when your workspaces here last saw each):

- **A device removed** in Settings › You (its key revoked) is not offered from, and any computer of yours takes
  its holders off the store as it next writes its own.
- **This computer itself** (a holder with its signing key, for a workspace it does not hold, taken off some way
  other than *Remove this device from this workspace…*) is not offered from.
- **One not heard from in two weeks** (`HOLDER_STALE_MS`; heard: its own daily word, or seen by your workspaces
  here) is not offered from while another holder has been. Where none has, all stay: a computer in a drawer for a
  month is still where the workspace is, and it is not hidden.
- **The order:** a device connected now first, then the one heard from latest. The copy tries them so.

The phone's old self from the report goes from the list two weeks after it was last on, or at once where it is
removed in Settings › You (which also stops it syncing, 0433).

### Said as a copy from them

The menu says *Copy “IPQ” here from Mateo’s Mac…* (two: *from Mateo’s Mac or iPhone…*), not *Open “IPQ” here…
(on …)*; a backup: *Copy “IPQ” here from your backup at …*. The lists in Settings › You, Add a workspace, the
page with no workspace and the welcome say *from …*, not *on …*. The question before a copy and the notice after
it say *this device*, not *this computer*, as a phone asks them too.

### An unnamed device keeps the system's name as written

A device whose person has not named it is called by the system's name as the system gives it (`unnamedDevice`:
`KURAA_DEVICE_NAME`, else the host name, through `deviceLabel` as a given name is), not slugged: "iPhone", not
"iphone". Remotes are made of names where they are needed (`Identity.addRemote`), as for names given since 0332.
A workspace that already keeps a slugged name keeps it until the device is named.

## Not decided

- Telling an app installed again from the device it was before (the same phone): nothing both keep is known to
  this design; two weeks, or Remove…, settle it. *Known limit.*
- Whether a device not heard from in a long while should be offered for removal in Settings › You. *Settled by [1109](1109-ten-more-open-questions-answered.md).*

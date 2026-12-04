# 0376 · Your workspaces on all your computers

**Status: proposed.** The owner: *"I'm a person with three different devices. I have several
workspaces. If I join or create a new workspace, I have to add it manually to every single device. I
want devices to be able to decide which workspaces they belong to, but is there a good way to simplify
this joining process across devices/servers? Is there a way to communicate which workspaces my
personal identity is connected to?"* Then, given the proposal below: *"yes, write it up"*.

## What is there now

- **Being in a workspace is a person's, not a computer's.** A device is in where it signs with a key
  its person vouched for and the policy has that person in ([policy](../policy.md), *Which devices
  are in*; [0072](0072-ranks-devices-and-changes-not-kept.md)). Each computer of yours has such a key
  (one for all its workspaces, [0035](0035-identities-and-signing-keys.md)), so once you are in, a
  second computer of yours needs no invite. It needs only to know the workspace and have a device to
  copy from.
- **Copying with no invite is built.** `copyFromDevice` (`peers/join.ts`, [0170](0170-signing-in-to-a-server-from-a-browser.md))
  makes a copy for another computer of a person already in, given the workspace's id, secret,
  genesis, branch and records, and a device of it to copy from. Seats use it, from their server's
  copy. Your settings' store uses it over the network, from another computer of yours (`youStore.ts`,
  [0205](0205-your-settings-kept-in-step.md)).
- **But nothing tells your other computers what you are in.** Each one is joined by hand: an invite
  link made for yourself, or pairing words ([0171](0171-pairing-words.md)), once for each workspace and
  each computer. With three computers and several workspaces, that is a dozen joins, and each new
  workspace is two more.
- **Your settings' store** (0205) is a workspace with one member, you, kept in step among your
  computers, carried with your identity (the `kuraa-id:` line, and so pairing words), on no list of
  workspaces. It already keeps what must reach only your own computers sealed, with a key only they
  hold ([0206](0206-credentials-and-the-version-timing.md)).
- **Taking a computer off a workspace** is already two things in the app: **Remove this device from
  this workspace…** (this computer stops syncing it and takes it off its list; you stay in, and no one
  is told) and **Leave this workspace…** (you are taken out, and everyone is told).

## Proposed

### Your workspaces kept in your store, sealed

Your store gains one entry for each workspace you are in, sealed with 0206's key:

| In an entry | Why |
| --- | --- |
| the workspace's id, secret, genesis, branch and records | what `copyFromDevice` is given |
| its name | to show it before it is copied |
| the computers of yours that hold it (their keys and names) | whom a copy comes from, and *On your laptop, your phone* where it is shown |
| the workspace's servers (their keys) | a copy when none of your computers that hold it is on |

**Sealed, whole**, as a shared credential is: the secret is what finds the workspace's devices and
connects to them, and the name and the list say what you are in. A copy of the store anywhere else
(your personal backup on a git server, [0115](0115-a-personal-backup.md); a seat, or a server holding
the store, 0205's part 3) holds the entries but cannot read them.

**Written by your computers as things happen.** Each computer keeps the entries for the workspaces it
holds:

- one **made** or **joined** here (by a link, by pairing words, or copied from your list): its entry
  written, or this computer added to it;
- a **new secret** (a removal makes one, [0068](0068-people-and-their-computers.md)): the entry
  rewritten by the computer that takes it;
- **Remove this device from this workspace…**: this computer taken off the entry, which stays;
- **you are out** (you left, or were taken out): the entry dropped, by the first computer of yours
  that holds the removal. Your other computers are out already (the policy), and say so as now.

**Merged as your settings are**, each entry a setting of its own (`workspace:<id>`), the later change
winning (0205). The list is only a pointer: whether you are in is still the policy's to say, and a
computer that copies from an entry for a workspace you have since left is simply not let in.

**The computers you have now** write the entries for what they hold the first time they run a Kuraa
that does this, so the list starts full.

### Each computer decides

A setting of this computer's own, in Settings › You, *Workspaces you are in on your other
computers*:

- **Offer them here** (the default): the workspace menu gets a quiet part, *On your other computers*,
  each with its name, where it is held, and **Open here**, which copies it (as below). Nothing is
  copied until you ask.
- **Copy them here**: each workspace in your list that this computer does not hold, and has not been
  taken off, is copied as it appears.
- **Don't offer them**: as now.

**Taken off here stays off.** A workspace this computer was removed from (**Remove this device from
this workspace…**), or whose offer you dismissed, is kept on this computer as one not to offer or
copy again, in any of the three. It is still listed, under *Removed from this computer*, with **Open here**.
That choice is this computer's, so it is kept here, not in the store.

The same on every kind of device, the phone as much as the desktop (no special cases for phones).
What a phone has room for is its own choice above, and later the job of large files fetched on demand
(proposed on `worktree-large-files-on-demand`, held by the owner).

### Copying from your list

**Open here** (or **Copy them here**) is `Hub.copyFrom` with the entry as its source: the workspace's
id, secret, genesis, branch and records, and as the device to copy from, one of **your own computers**
that holds it, the one seen most recently first, as the phone dials devices
([0327](0327-a-phone-syncs-in-the-background.md)); else one of the workspace's servers. It shows
its person's vouch in its hello, as every computer of yours does, and is sent what you read
(`Policy.mayRead`), as any of your computers is.

A copy's first fetch is taken as it comes from the device it copies from (0170). Here that device is
your own computer or the workspace's server, which hold everything you read in any case: no stranger's
device makes your first copy.

### Servers you run

A server in a workspace as itself (an always-on device with no person, [0099](0099-servers.md)) is not
one of your computers. It has no identity, cannot read your store, and is let in only by the owner's
invite link for a server (**Add a server…**). Two ways were weighed:

| Way | For | Against |
| --- | --- | --- |
| **A. Your servers, added by your computers** | the server stays a device with no person (0099, 0110); nothing of yours on it | only where you may add a server: today, the workspaces you own |
| **B. The server one of your computers** (your identity on it) | the list covers it, with nothing more | it would hold your sealing key and read your shared credentials, which 0206 keeps from servers; its commits yours |

**Recommended: A.** Settings › You gains **Your servers**: a server you run, named once by its address
and access code, a credential shared among your computers as 0206 shares one (sealed in the store), so
any computer of yours can use it. Beside each, **Add to every workspace I own**, off until turned on.
On, a computer of yours that holds a workspace you own, and does not find that server in it, makes
the invite for a server and hands it to the server's own join (its hub's API, with its access code),
with nothing pasted. A new workspace you make gets it as soon as it is made.

Seats stay as they are: a browser signed in to a server copies each workspace of yours that the server
holds (0170). Seats are never given the sealing key (0206), so they cannot read your list. A server you
added as above holds the workspace, so your seat on it does too.

### Not in your identity, and not for others

The list is not carried in your identity (a record it signs), nor shown to anyone else. 0205 weighed
carrying settings with the identity and chose the store: an identity has no way of spreading by
itself, and its key can change. Here there is one reason more: anyone shown your identity (each
workspace you are in holds it) would learn which other workspaces you are in.

## What it changes for safety

- **Your identity's line is worth more.** It already carries the store's secret and the sealing key
  (0205, 0206), so a computer that takes it already gets your settings and shared credentials. Now it
  gets your workspaces too, with one step each, or none. That is the purpose. It is also why pairing
  words stay short-lived and spent on a wrong guess (0171).
- **A lost computer.** **Lost or stolen…** revokes its key in every workspace and in your store, and
  each makes a new secret (0068). The entries it held carry the old secrets, which find nothing
  once the new ones are made. It held those workspaces itself in any case.
- **Nothing a workspace's policy decides changes.** No one new is let in; what a device is sent is
  what it was; the list only spares typing.

## Steps

1. **The entries.** Written, rewritten and dropped as above; sealed; the first-run fill. Nothing
   shown. Its test: a workspace made on one computer appears, sealed, in the store another reads;
   a new secret rewrites it; leaving drops it.
2. **Open here.** *On your other computers* in the workspace menu; `copyFrom` from an entry, dialling
   your own computers, then the workspace's servers; *Removed from this computer* kept on the device.
3. **The computer's choice.** Offer, copy, or don't offer, in Settings › You, with the default
   *Offer them here*.
4. **Your servers.** Named in Settings › You, shared as a credential; *Add to every workspace I own*.

Steps 1 and 2 are the change people feel; 3 and 4 can follow, each a merge of its own.

## Not decided

- **The default**: *Offer them here*, or *Copy them here*. Offering is proposed: a computer gets no
  workspace, nor its disk use, that nobody asked for. A computer you just set up might take
  everything at once: the welcome could ask, once.
- **Records in the entry**: they are signed, every member's to hold, and grow with the workspace's
  history of membership. If a workspace's grow large, the entry can carry only the genesis and let the
  first copy fetch the rest from the device it copies from, if `copyFromDevice` learns to.
- **Admins adding servers**: today only the owner makes a server's invite (0099). If admins may, *Add
  to every workspace I own* could become *… where I may add one*.
- **A workspace on two of your computers that never meet**: each writes itself into the entry, and the
  entry merges them. No question there, but each computer copying from the other needs them both
  online once, or a server of the workspace.

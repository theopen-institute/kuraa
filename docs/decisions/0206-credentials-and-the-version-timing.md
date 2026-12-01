# 0206 · Credentials, and how soon a version is saved

**Status: decided; not built.** Step 4 of [0201](0201-settings-the-hosts-the-workspaces-and-yours.md),
which left two things to decide with the owner: *"Credentials and the version timing: where each goes."*
The owner chose **B** for credentials (*"Yes, do B."*), a reMarkable pairing **on one computer for now,
configurable from Settings**, and **A** for the version timing (*"Do A"*); see *Decided*. Building B
waits for 0196's step 10, as below.

## Credentials

### What is there now

A reference library's key (0177) and a device's pairing (0181) are kept by the host, for its person, on
its computer: `<kind>/<id>.json` beside the person's key, readable only by them (`PersonCredentials`,
`credentials.ts`), never in a workspace, a commit, a log or a page. The owner, in 0181: *"Personal
credentials should not be stored in the workspace. They're configuration details, not workspace data.
[…] If we need a way to sync that, that's a separate problem to tackle."* So each computer of yours, and
each seat on a server, is given its own: the Zotero key typed again; the reMarkable paired again.

0201 called them neither a settings tier nor kept in step: personal data a host keeps, because the host
is what uses them. [0205](0205-your-settings-kept-in-step.md) gives your settings a store kept in step
among your computers; whether credentials may go there is this question.

### The choices

| | What | For | Against |
| --- | --- | --- | --- |
| **A. Each host its own** (as now) | typed or paired again on each computer | nothing to leak beyond the computer it was given to | a second computer, or a seat, asks again |
| **B. In your store, sealed for your own computers** | a credential you choose to share kept in the store, sealed with a key only your own computers hold (made with the store, carried in the `kuraa-id:` line, never given to a seat or a server) | given once, on every computer of yours; a server holding your store cannot read it | a seat still asks for its own; one more key to carry |
| **C. In your store, as your settings are** | kept as any setting | everywhere, seats too | a server that holds your store, or a seat's, reads your keys (0110) |

### Recommended, and chosen: B, for each credential, where its component allows it

*Sealed* means encrypted with a key only your own computers have: a copy of your store anywhere else (a
seat, a server holding it, your personal backup on a git server) holds the credential, but cannot read
it.

- **Beside each credential, *Use on all my computers***, off until you turn it on: then it is sealed into
  your store, and your other computers use it without asking. Off again, it is taken out of the store
  (your other computers forget it; this one keeps it).
- **A component says whether its credential may travel.** A Zotero key may: it is a key, the same
  anywhere. A reMarkable pairing may not, unless its component says so: reMarkable counts each pairing as
  a device of the account, and one pairing on several computers may be refused or confuse its list of
  devices. So the contract gains a word for it (`travels`), absent meaning *no*.
- **reMarkable: one computer for now, configurable.** The owner: *"ideally every computer would do it,
  but we'll have to test if that works. Keep it to one device for now, configurable from the settings."*
  Its component says its pairing travels **only where you allow it**: a setting of the reMarkable's own
  (in its settings for you), off by default, which offers *Use on all my computers* beside its pairing.
  Tried across computers, and found to work, the default can change.
- **Seats and servers never get the sealing key.** A seat is given the store (0205) but cannot open what
  is sealed; for someone who only uses a browser, credentials are the seat's own, as now.
- **It waits for 0196's step 10**, which moves reference libraries and devices into their features and
  keeps credentials in the core, offered to them through the context: the `travels` word, and where the
  choice is shown, are best made once there.

## How soon a version is saved

### What is there now

Two of the host's settings time what happens to edits (`HostTimings`): **how soon edits are written** to
the file (`saveSeconds`, `--flush-ms`, 2 seconds) and **how soon a version is saved**, a commit after so
long without edits (`versionSeconds`, `--commit-ms`, 30 seconds; and at most every 5 minutes while
editing goes on). A room's versions are committed by the device leading it (0077), so in a shared
workspace the history everyone sees is cut at whichever leader's timing applies.

### The choices

| | What | For | Against |
| --- | --- | --- | --- |
| **A. The host's** (as now) | each host's operator sets it | nothing changes; one setting fewer for a workspace | a workspace's history is cut differently by whoever leads a room |
| **B. The workspace's, the host's when the workspace says nothing** | a workspace setting, read by whichever device leads | one rhythm of versions for everyone in it | one more workspace setting, for something few will change |

### Recommended, and chosen: A, for now

How soon edits are written stays the host's either way: it is how often this machine's disk is written.
For versions, nobody has asked for a rhythm per workspace; *Save version* (0043) marks a version by hand
whenever it matters; and the difference between leaders is seconds, in a history people browse by named
versions and days. If a workspace asks for it (a group that wants fewer, larger versions), B can come
then, as a workspace setting with the host's as its default, changing nothing for anyone else.

## Decided

1. **Credentials: B.** A credential you choose to share is sealed in your store for your own computers
   alone, offered where its component says it may travel. Built with 0196's step 10 (credentials kept by
   the core and offered to components through the context), as `travels` is a word of the contract.
2. **reMarkable: one computer for now**, its pairing travelling only where a setting of its own allows it
   (off by default), so that whether reMarkable accepts one pairing on several computers can be tried.
3. **How soon a version is saved: A**, the host's, as now. How soon edits are written is the host's in
   any case. A workspace's rhythm can come if a workspace asks for one.

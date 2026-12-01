# 0203 · Your settings kept in step: a workspace of your own

**Status: proposed.** Step 3 of [0201](0201-settings-the-hosts-the-workspaces-and-yours.md), which
left it for a decision of its own: *"How You is kept in step is a decision of its own (step 3)."*
Nothing is built. Building waits, as 0201 says, for the components' review
([0196](0196-components-from-elsewhere.md)) to reach a pause; its parts 1 and 2 touch no contract and
could go first. The owner: *"write the decision record for step 3"*.

The owner's direction, in 0201: settings are kept at three levels, **Host**, **Workspace** and
**You**, and **You** is *"User level, shared among devices"*, each setting of yours *"shared by default
and can be overridden"* on a device (0201, step 2).

## What is there now

Everything in **You** is kept in each browser, or in the desktop app's web view, through
`@kuraa/feature-kit/storage` (0173), and goes nowhere else:

| Kept as | What | Where it belongs |
| --- | --- | --- |
| `kuraa:settings` | your name, email, colour; the host's address and its access codes | **You**; the address and codes **this device's** |
| `kuraa:editors-off` | formatting as you type, by format | **You** |
| `kuraa:features-hidden` | the features you hid | **You** |
| `kuraa:theme`, `kuraa:themes` | your theme, and themes of your own (0196) | **You** |
| `kuraa:keys` | commands you gave other keys (0196) | **You** |
| `kuraa:annotations-whose`, `kuraa:preview-on-save` | whose comments are shown; preview on saving | **You** |
| a feature's own keys (`kuraa:words:day-target`) | its settings for you | **You** |
| `kuraa:layout`, `kuraa:navigation-width`, `kuraa:sidebar-view`, `kuraa:files-collapsed`, `kuraa:open-file`, … | what the app remembers of how you left it | **this device**, not settings (0201) |
| `kuraa:room-cache`, `kuraa:connection`, `kuraa:forget`, … | the app's own workings | **this device**, not settings |

So a second computer, or a browser on a server, starts again from nothing: another colour, every
feature shown, your word target gone. And a feature's settings for you are its own keys in the
browser: the core cannot tell them apart from what it remembers.

## What is decided

### Your settings are a workspace of yours, with one member: you

The store 0201 called "likeliest" is a **workspace**, a git repository, kept beside your identity
(`~/.kuraa/you/`, by `person.json`), whose policy has you as its owner and no one else. Your
computers are in it as your devices are in any workspace: by a signing key your identity vouches for
([policy](../policy.md), *Which devices are in*). Everything a workspace already does, it does:

- **Kept in step by the code that syncs workspaces**: found by a topic from its secret, connections
  encrypted, only fetching, merges the same on every device (0025, 0028, 0050).
- **No invite link.** A computer of yours that knows the store's secret and shows its key is vouched for
  by you is let in, as a device already is that proves it is in (0136). Your identity is what admits it.
- **A lost computer is out of it** when you revoke its key, as from every workspace, and the store's
  secret is made anew (0050, 0068).
- **History, and backups.** Every change is a commit; your personal backup (0115) can keep a copy, as of
  any workspace, and a server of yours can be added to hold it while your computers are off (0099),
  if you add one.

What it does not do: it is **not on any list** of workspaces, opens no rooms (nothing in it is
edited live), and the app shows none of its files. The host writes them when you change a setting,
and reads them when they change.

Other ways were weighed:

| Way | Why not |
| --- | --- |
| Kept by a server | leaves out everyone without one; Kuraa works without a server |
| Carried with your identity (a record it signs) | your identity lives on the computers you took it to, and its key can change (0035, `kel.ts`); it would need its own way of spreading, which a workspace already has |
| Carried in the workspaces you share | someone with no shared workspace, or a computer in none of them yet, would get nothing; your settings would reach everyone in them |
| Only the personal backup | needs a git server; a backup, not a way for computers to meet (0115) |

### Its id and secret go where your identity goes

The store's id and secret are made with your identity, kept in `person.json` with it (an identity made
before this gets them the first time a host reads it), and carried wherever the identity is carried:

- in the **`kuraa-id:` line** (Copy identity, 0038) and so in **pairing words** too (0171), which carry
  that line as it is: a computer that takes your identity takes your settings;
- to a **seat** on a server (0170, 0174), with the vouch for the seat's key, by whoever signs it (your
  app, or your browser for someone who only uses one). The server then holds a copy for the seat, and
  reads it, as it reads everything it holds (0110); nothing in it is secret (see *What is not in it*).

A computer with no identity yet keeps You on the device, as now, until it has one.

### What is in it

One file for each kind of setting, each JSON, written whole by the host:

| File | Holds |
| --- | --- |
| `you.json` | name, email, colour; theme; whose comments are shown; preview on saving |
| `editing.json` | formatting as you type, by format |
| `features.json` | the features you hid; each feature's settings for you, by its id |
| `keys.json` | commands you gave other keys |
| `themes/` | themes of your own (0196), each a file |

**Merged by setting**, as `.kuraa/features.json` is (0189, `mergeFeaturesFile`): each setting taken from
the side that changed it. Where both changed the same setting, the one changed **later** wins (by its
commit's time, then by the lower device key), since both sides are you and the later choice is the one
you meant. The same on every device, as every merge must be (0025).

### What is not in it

- **This device's**: the address and access code of a host elsewhere; this computer's signing key; what
  the app remembers (0201); and, once step 2 is built, settings **Only on this device**, which stay on
  the device and apply over yours.
- **Credentials** (a reference library's key, a device's pairing): kept by each host for its person, as
  now. Whether they ever go in the store is step 4 ([0204](0204-credentials-and-the-version-timing.md)).

### The page reads and writes You through its host

Where the page's person is its host's (the desktop app; a host listening only on this computer, whose
access code makes you its owner, 0047; a seat on a server), **You** comes from the host:

- `GET /hub/api/you` answers your settings; `PATCH /hub/api/you` changes some, committed at once; the
  hub tells its open pages when they change (another computer of yours changed one), and they apply it
  as it comes.
- **The first time** a host has a store and a page brings settings of its own (kept in the browser
  before this), the page sends them once and they fill in **only what the store does not have yet**: a
  computer joining you takes your settings, rather than overwriting them with its own.
- **Elsewhere** (a page of a host whose person is someone else, as on a host shared over a network
  without seats), You stays in the browser, as now.

### Components' settings for you go through the feature kit

A feature's settings for you are its own browser keys now, so the core cannot carry them. The feature
kit gives each feature **`ctx.you`**, its settings for you (`get`, `set`, `onChanged`), kept in
`features.json` under its id, with an override on this device applied (step 2). A feature that keeps
using the browser directly goes on working, on that device alone. Words' daily target moves to it
first. This adds to the feature contract (a minor version, 0196) and so waits for its packaging to
settle.

## Parts

1. **The store, on one computer**: made with the identity (and for an identity from before), its id and
   secret in `person.json` and the `kuraa-id:` line; the host's `/hub/api/you`; the page's You read and
   written there, what the browser kept sent once. Useful alone: the desktop app and a browser on the
   same computer share your settings.
2. **Kept in step**: the store synced as a workspace, among your computers; let in by your vouch; out
   when a key is revoked, the secret made anew.
3. **Seats**: a seat given the store with its vouch; a browser on a server sees your settings.
4. **Components**: `ctx.you` in the feature kit, Words' target moved to it (a contract change, after
   0196's packaging).

Parts 1 to 3 touch no contract. Part 2 adds a kind of workspace the peer layer opens without a list
entry; whether that needs `PROTOCOL` raised (an older Kuraa offered the store's topic would not know
it) is for its building to say.

## Left open

- **Layout by screen size**, from 0201: when layout settings come, a narrow and a wide layout kept in
  You may serve better than an override on each device.
- **A setting a workspace suggests** (0201): none now.
- **Several people on one login**: each person is one login (0035); a shared login shares a store, as it
  shares an identity.

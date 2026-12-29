---
status: in progress
area: interface
---
# 0205 · Your settings kept in step: a workspace of your own

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0379](0379-folds-follow-you.md), [0582](0582-pnpm-dev-reads-your-settings.md), [0673](0673-every-setting-said-by-you.md), [0857](0857-the-iphones-keyboard-and-folds-as-it-starts.md), [1018](1018-a-cut-keys-chain-read-and-no-second-settings-store.md), [1090](1090-settings-asked-for-as-they-open.md) and [1091](1091-a-change-the-host-has-not-taken-is-kept.md).
<!-- /made -->

**Status: going ahead; parts 1, 2 and 4 built** (see *Parts 1 and 2, as built* and *Part 4, as built*;
part 3 waits on a question). Step 3 of
[0201](0201-settings-the-hosts-the-workspaces-and-yours.md), which left it for a decision of its own:
*"How You is kept in step is a decision of its own (step 3)."* The owner: *"write the decision record
for step 3"*; then, asked whether this is *"like a hidden workspace that just handles settings on the
backend"* (it is), *"go ahead with parts 1 and 2"*, ahead of the hold 0201 put on the rest until the
components' review ([0196](0196-components-from-elsewhere.md)) reaches a pause, as they touch no
contract. Themes stay in the browser until then (0196 built them). *Since [0471](0471-export-styles.md), step 5:
your themes, with their fonts, and the theme you chose are kept in the store (`themes/`, and `theme` in
`settings.json`).*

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
| `kuraa:layout`, `kuraa:navigation-width`, `kuraa:sidebar-view`, `kuraa:files-collapsed`, `kuraa:open-file`, … | what the app remembers of how you left it | **this device**, not settings (0201) | *Since [0379](0379-folds-follow-you.md): the folds yours, kept with the file tree's settings for you.*
| `kuraa:room-cache`, `kuraa:connection`, `kuraa:forget`, … | the app's own workings | **this device**, not settings |

So a second computer, or a browser on a server, starts again from nothing: another colour, every
feature shown, your word target gone. And a feature's settings for you are its own keys in the
browser: the core cannot tell them apart from what it remembers.

## What is decided

### Your settings are a workspace of yours, with one member: you

The store 0201 called "likeliest" is a **workspace**, a git repository, kept beside your identity
(`~/.kuraa/you/`, by `person.json`), whose policy has you as its owner and no one else. Your
computers are in it as your devices are in any workspace: by a signing key your identity vouches for
([policy](../wiki/Policy-in-full.md), *Which devices are in*). Everything a workspace already does, it does:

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

The store's id and secret are made when it is founded, the first time a host of yours keeps your
settings, and kept in its own repository's config, as any workspace's are (`person.json` is written whole
by every import and recovery, so what else it held would be lost). They are carried wherever the identity
is carried:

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
the side that changed it. Where both changed the same setting, the one changed **later** wins, since both
sides are you and the later choice is the one you meant. The same on every device, as every merge must be
(0025).

*As built (parts 1 and 2), simpler:* one file, `settings.json`, each setting kept with **when it was
set** (`{ "color": { "value": "#30a46c", "at": … } }`), so the later change is told from the file alone,
not from commits; a tie in time goes to the same value on every device. A change is never dated before
what it replaces, so a computer whose clock is behind still makes the later change. Settings of kinds a
Kuraa does not know (a newer one's) are kept and merged the same way.

### What is not in it

- **This device's**: the address and access code of a host elsewhere; this computer's signing key; what
  the app remembers (0201); and, once step 2 is built, settings **Only on this device**, which stay on
  the device and apply over yours.
- **Credentials** (a reference library's key, a device's pairing): kept by each host for its person, as
  now. Whether they ever go in the store is step 4 ([0206](0206-credentials-and-the-version-timing.md)).
  *Since 0206:* one you choose to share goes in it **sealed**, with a key only your own computers have.

### The page reads and writes You through its host

Where the page's person is its host's (the desktop app; a host listening only on this computer, whose
access code makes you its owner, 0047; a seat on a server), **You** comes from the host:

- `GET /hub/api/you` answers your settings; `PATCH /hub/api/you` changes some, committed at once.
  What another computer of yours changed reaches an open page at once: the store's keeper tells the hub
  when `settings.json` changes (a change here, or a merge of another computer's), and the hub says
  `{ type: 'you' }` on every workspace's change feed ([0204](0204-a-change-feed-for-every-page.md)); the
  page asks again then, and whenever it comes back to the feed. (First built on the page's ten-second
  asking, before 0204's feed was on `main`.)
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
   *Built as [0384](0384-a-seat-keeps-your-settings.md): the owner chose that the browser founds it.*
   *Not built: a question first.* For someone with the app, the approval that vouches for their seat
   can carry the store, and the seat copy it as a second computer does. For someone who only uses a
   browser there is no store of theirs to copy: the seat would found one, and what a key a server holds
   signs changes no policy (0174), the founding included. Whether the browser signs the founding with its
   present key, as it signs other changes to a workspace (0174), is for the owner.
4. **Components**: `ctx.you` in the feature kit, Words' target moved to it (a contract change, after
   0196's packaging). *Built*, the components' review paused (the owner: *"Check its status and
   continue"*): see *Part 4, as built*.

### Part 4, as built

- **The feature contract is 2.3**: `FeatureClientContext.you` (`get`, `set`, `onChanged`), `@since 2.3`. A
  feature written for 2.3 is refused by an older core, as 0196 has every minor.
- *Since [0379](0379-folds-follow-you.md): each key of a feature's settings is a setting of its own (`feature:<id>:<key>`).*
- **Each feature's settings for you are a setting of their own** in `settings.json` (`feature:<id>`, a JSON
  object of at most 64 KB), merged apart from every other feature's, the later change winning; taken away,
  kept as `null`, so the later of a change and a taking away wins. `/hub/api/you` answers them as
  `features: { <id>: settings }` and takes a change of them the same way.
- **In the page** (`you.ts`): a feature's settings for you are the store's where the hub keeps your
  settings, else this browser's (`kuraa:you-feature:<id>`); `onChanged` is told when they change here, or on
  another computer of yours (each feature only for its own). The context tracks the subscription, undone when
  the feature stops (0189).
- **Words' daily target** is kept there: read and set through `ctx.you`, a target this browser kept before
  (`kuraa:words:day-target`) taken into your settings the first time, once.
- **Not built**: *Only on this device* for a feature's settings for you (0201, step 2); and the other
  components that keep settings for you in the browser (whose comments are shown, preview on saving) are
  theirs to move to `ctx.you`.

Parts 1 to 3 touch no contract. Part 2 adds a kind of workspace the peer layer opens without a list
entry; whether that needs `PROTOCOL` raised (an older Kuraa offered the store's topic would not know
it) is for its building to say. *As built: it does not.* The store is an ordinary workspace to the peer
layer; only a Kuraa with this decision ever has its secret.

### Parts 1 and 2, as built

- **The store** (`youStore.ts`, `YouKeeper`): `~/.kuraa/you/` beside `person.json` (`youDir`), opened
  by the hub with `startHost` and the hub's peer options, founded the first time (an id, a secret, and a
  policy whose owner is you: `ensureGenesis`), kept out of `entries` and `hosts`, so it is on no list and
  at no `/w/<id>`; its own access code, given no one. `kuraa.youperson` in its config names whose it is:
  an identity replaced by another's puts the store aside (`you.replaced-<time>`) and founds one for the
  new identity, filled with what the old one had.
- **Its file and merge** (`you.ts`): `settings.json` as above, merged by a text type of its own
  (`youType`, `kuraa-you@1`), registered only on the store's host, so no other workspace's merges change
  and `MERGE_VERSION` stays.
- **Who keeps it**: a hub given `you: { dir }` while it is its owner's (0047) and not a server's: the
  desktop app, and `pnpm host` unless `KURAA_YOU=off`. `pnpm dev` passes `KURAA_YOU=off` (`KURAA_YOU=on
  pnpm dev` keeps it), so dev servers, restarted at each change and run in every worktree with your real
  identity, leave it to the desktop app. **One process a login**: a lock beside it (`you.lock`, the
  process's id); another live process holding it, the page keeps your settings, and this one asks again
  each minute; a lock left by a process that is gone is taken.
- **In the identity's line**: `exportPerson(p, you)` adds the store as a device of it knows it (the
  workspace's id, secret, genesis, branch, records, and this device's key and name, as a seat's copy is
  made from, 0170); Copy identity and Show as words carry it. Importing a line that carries it starts
  `YouKeeper.join` before the identity's change could found another store: `copyFromDevice` from that
  device, as a seat copies its workspaces; the store here, if any, put aside and filled in. Not reached
  (the other computer off), the store here is put back.
- **The page** (`you.ts` in the client): your name, email and colour, formatting as you type, and the
  features you hid come from the hub where it keeps them; the first time, what the browser kept fills in
  what the store lacks (an empty name or email is none). Each is still kept in the browser too, for a page
  of a host that does not keep them. A feature's own settings for you (whose comments are shown, preview
  on saving, Words' target) wait for part 4.
- **Tests**: `you.test.ts` (the file and its merge), `youStore.test.ts` (founded and changed; the lock;
  two computers of one person on a test network, the second taking the store from the first's line and
  each taking the other's changes; a hub at `/hub/api/you`, on no list), and the client's `you.test.ts`.

## Left open

- **Layout by screen size**, from 0201: when layout settings come, a narrow and a wide layout kept in
  You may serve better than an override on each device.
- **A setting a workspace suggests** (0201): none now.
- **Several people on one login**: each person is one login (0035); a shared login shares a store, as it
  shares an identity.
  *Done in [0479](0479-several-people-signed-in-at-once.md): several people at one login, each with their own settings and keys.*

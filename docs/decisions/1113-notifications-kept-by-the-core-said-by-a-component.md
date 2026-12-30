---
status: decided
area: components
changes: [0351, 0391, 0400, 0628, 1009, 1084]
---
# 1113 · Notifications: kept by the core, said by a component, reaching a phone that sleeps

> The owner (2026-12-30): *"I want to start thinking about a notifications framework, available to both core and
> components. How should it be organized, in core itself or as a component? I'd like to think first about data
> structure and then UI/UX."* Shown the split and the shape below, with three questions, and asked to explain each and
> recommend: *"1. Yes, and also we may need to start thinking about sub-host background processes for iOS, if needed,
> since the host is too big for quick processing. Anything you build should be based on extensibility more broadly. If
> we need a push notification architecture, think about that too. 2. Yes 3. Yes"*.

**Status: §1–6 decided by the owner (2026-12-30); §7 (the host in stages) and §8 (pushed notices) proposed, for the
owner's answer (*Not decided*, below). Nothing built. The list's look and use (UI and UX) come next, in a record of
their own.**

## What there is

- **The core gathers notices** (0628): host-kit's `kuraa.notices` 1.0 tells listeners that something was said
  (`ctx.notice`), that a render or run ended, and how sync stands. The core decides nothing of what is shown.
- **System notifications decides and delivers** (`components/notifications`): kinds turned off, 30 s for a render, an
  hour for sync trouble; the system's notification, or the page's own on a browser.
- **Four kinds, fixed by the kit**: `comments | done | sync | update` (feature-kit's `NOTICE_KINDS`). A component from
  elsewhere cannot add one.
- **In the page**: `page.notify()`, one toast at a time (0351); and bars made one by one: changes not kept (1084), a
  newer server (0951), a recovery key not saved (0949), the link bar, the access bar, the error banner, Health.
- **Nothing is kept.** No list, nothing read or unread, nothing that goes from one of a person's devices to the
  others. 1084's *seen on one of your devices, seen on them all* has nowhere to live.

## 1. Where it lives

**The core keeps the record; a component says it.** 0628's line, carried on: the core keeps the facts, components
decide what is shown.

- **The core (and its kits)**: what a notification is; raising and withdrawing one, from a host half, a page part and
  a background part (§7); each device's list; the read state, carried between a person's devices; `may: notify`; and
  a minimum that is always there: one place over the page for what needs you now (§5), and the toast.
- **A component, Notifications** (today's System notifications, grown): the list (its UI, next), the system's
  notifications, pushed notices (§8), grouping, the switches (§4).
- **Why the core**: every component must be able to raise a notification without depending on another being on; the
  read state must follow the person, which is the core's sync; and some notifications must be seen even with the
  component off (changes not kept, a device refused).

## 2. A notification

Two natures:

- **An event** happened once: *Ana replied to your comment*.
- **A condition** is true until it is not: *Not syncing*, *3 changes not kept*, *Update ready*. It is withdrawn when
  its fact ends, as sync trouble's already is (0651); this makes that general.

```ts
interface Notification {
  key: string;              // stable, from the fact, within its source: "comments:c_81f2". Raised again, it replaces.
  source: string;           // a component's id, or 'core'
  kind: string;             // one the source's manifest declares (§4); no longer a closed list
  nature: 'event' | 'condition';
  importance: 'passing' | 'normal' | 'urgent';   // passing: a toast and gone; urgent: the place over the page (§5)
  for?: string[];           // the persons it is for, where it is not only this device's person's (§8)
  about?: { workspace?: string; path?: string; anchor?: string };  // what a click opens
  by?: string;              // the person whose act it was: grouping, and none of your own
  title: string;            // plain words, capped as noticeOf caps them
  body?: string;
  at: number;
  group?: string;           // several keys said as one: "3 replies on Chapter 2"
  actions?: { id: string; label: string }[];      // answered by the source
}
```

`page.notify()` and `ctx.notice` stay, as a passing event with a key made for it: what calls them now goes on working.

## 3. Worked out, not sent; what is read, carried

- **Each device works out its own notifications from what it holds**: the reply is in the comments, the trouble in the
  sync state. As long as a key comes from the fact (`comments:<the comment's id>`), two devices that work out the same
  notification give it the same key.
- **The list is the device's**: kept in its state, made as commits and facts come, never synced. A device starts from
  where it joined: nothing from before is brought up on a new device.
- **The read state is the person's**, and alone is carried between their devices:

  ```ts
  interface ReadState {
    dismissed: Record<string, number>;   // key → when; let go of after 30 days (as 1084)
    seenUpTo: Record<string, number>;    // a source's (or a source's in a workspace) newest seen: what is "new"
  }
  ```

  Dismissed on one device, so on all: each device withdraws its system notification of that key as the read state
  reaches it.
- **No new way in**: another person reaches you only through shared data you already take. A notification is not a
  message anyone can send you (§8 keeps to this).

## 4. Kinds and their switches

- **A component declares its kinds in its manifest**: id, label, on or off by default. The four of today become the
  core's and the comments' declarations.
- **Shown under Notifications** (1009's topic), grouped by the component's name, a switch each; and the same switches
  on each component's own page (1027): one setting, shown twice. A label only, no line beneath (0876).
- **The kinds are the person's, carried to their devices**; one switch is the device's: *Notifications on this device*.

## 5. Conditions, and the bars over the page

- **A document's bars stay on the document**: the link bar, the access bar, that file's changes not kept. They are its
  context, seen while it is open; not notifications.
- **The workspace's and the app's conditions become notifications**: not syncing, changes not kept in several files,
  an update ready, a newer server, a recovery key not saved. Each keyed by its fact (`sync:<workspace>`,
  `notkept:<workspace>`, `update:<version>`), in the list, withdrawn once its fact ends.
- **One place over the page for what needs you now**: the most urgent condition, with *and 2 more*, which opens the
  list. In place of a bar for each.
- **That place, and the toast, are the core's**: what must be seen is seen with the component off. The component adds
  the list, the read state shown, the system's notifications.

A new condition is then a key and a title, raised in one call: the mend that generalises 1084 asked for, not another
bar.

## 6. A phone while the app sleeps

**Woken, it syncs and works out its own.** 0400's wake relay (`server-push`) is built: a device with work for a phone
asks the relay for an empty background push; the phone wakes for about 30 seconds, syncs over the devices' own
links, and now works out *Ana replied* itself and shows it. Nothing new is needed, and every notification is still
worked out from the facts.

Its limits are iOS's: two or three background pushes an hour, none under Low Power Mode, none to an app swiped away
until it is opened again. So a notification can come late, or only once the app is opened. §7 and §8 are how to do
better, should use show it is needed.

## How it opens to others

Each part is a seam a component from elsewhere can use, as the core's own do:

- **Who raises**: any component's host half, page part or background part, with kinds of its own.
- **Who works it out in the background**: a component's background part (§7), a narrow part that runs where the whole
  host does not.
- **Who delivers**: `kuraa.notices` 2.0 is a point for *ways to tell*: the system's notifications and pushed notices
  (§8) are two; another component may add one (mail, a chat service, a digest).
- **Who carries a push**: the relay's providers behind one interface (§8): Apple's now, others later.
- **Who shows the list**: a component, and one of several that may offer to (0417 §7).

## 7. Proposed: the host in stages, and what runs beside it

**The problem.** A round woken in the background (0327) starts the whole host when the app is not running: 284 MB at
most in 0327's measurement, and the modules of every component. The owner: *"the host is too big for quick
processing"*. And iOS's extensions (a notification's, a widget's, sharing into Kuraa) are other processes, with tens
of MB: about 24 MB for a notification's, as developers measure it (Apple does not publish it). The host will never run
there.

**Proposed: one host, started in two stages, on every device** (no phone special case):

1. **The sync stage**: the sync core 0601 cut out for Kuraa Notes (4.2 MB of modules against the host's 17), the
   person's keys through the signer, and the components' **background parts**. Enough for a round: sync, work out
   notifications, show them, push others' (§8). A background round and a wake start this stage only.
2. **The whole host**, loaded on top of it in the same process once a page connects (the app brought to the front, a
   window opened). Not a second host: no handing over, never two writers on one folder.

A desktop started at login in the menu bar (0244) starts the first stage too, until a window opens.

**A background part** is a third part a manifest may name (`"background": "./src/background.ts"`), beside its host
half and page part: sealed (0426), importing only a narrow kit (host-kit's `background`), given what changed and
the files it asks for, never the host. It contributes to points of its own, the first being *notifications worked out
from changes* (`kuraa.notices.derive`): given a workspace, the commits that came and a way to read a file, it gives
notifications (with `for`) and withdrawals. The comments' is the first. Other background work (a library refreshed, a
feed fetched) can take the same part later.

**What it rests on**: the sync core's boundary closed in Kuraa itself, 0792's R2, done in part: 30 run-time imports
from peers into the host's modules are left, the signer's among them.

**Beside the host, iOS's extensions** never run Bare or JavaScript. They are native (Swift, and Rust crates such as
the signer's) and meet the host through the app group's container, a *shelf*: small summaries the host writes (the
read state, the switches, the list for a widget) and a drop box they write into (a photo shared into Kuraa, a quick
note) that the host takes up at its next start. The notification extension is the first (§8).

## 8. Proposed: pushed notices

**The problem.** A background push is a hint iOS may hold (§6). A *visible* push is not held that way: iOS shows it
even to an app swiped away, and an extension of the app's may change it first. But a visible push carries its words,
and 0400 holds that nothing of a workspace passes through a service of ours.

**Proposed: a notice sealed to the phone, opened on it.**

- **The relay becomes a push relay** with two kinds of message: a wake (as now, empty) and a sealed notice (an alert
  push with `mutable-content`, its payload unreadable: an X-Wing seal, 0755, about 1.1 KB, within APNs' 4 KB). What it
  keeps and sees is what it sees now: a token, a time, a size.
- **Each phone has a notice key**, made by the app, for opening notices and nothing else: its private half in the
  keychain under an access group shared with the notification extension, its public half said in the hello beside the
  wake token (0400), with the kinds this person takes pushed (§4's switches, so a sender skips what is turned off).
- **Who pushes: the device whose commit it was.** The background part works out notifications on every device, with
  `for` (§7); each device keeps its own person's, and only the device that made the commit pushes those for others,
  where their devices say they take that kind pushed and are not linked to it now (one that is gets it by syncing).
  Signed by the sending device.
- **On the phone, the extension** opens it (CryptoKit's X-Wing, since iOS 26, or the signer's crate), checks it against
  the shelf's read state, and shows it under its key, so the one worked out later on the phone takes its place, and a
  dismissal anywhere takes it away.
- **The facts stay the truth**: when the phone's host next runs, it works out its own, and withdraws a pushed notice no
  fact holds up (one undone, or one made up by a member).
- **Who can push to you**: only devices you sync with hold your tokens (as with the wake); the relay limits each token;
  a person may take no pushed notices at all.
- **Providers behind one interface** in the relay: Apple's (APNs) now; Google's (FCM) once there is an Android app;
  Web Push for browsers (its payloads are encrypted already, RFC 8291); UnifiedPush and others, as components of the
  server's.

**One limit**: iOS does not let the extension drop a notice unless Apple grants the app the filtering entitlement
(`com.apple.developer.usernotifications.filtering`). Hence the kinds in the hello: a sender skips what you turned off.

## Kits and versions

- **feature-kit**: the `Notification` above, beside today's `Notice` (kept, read as a passing event); `NOTICE_KINDS`
  becomes the core's declared kinds.
- **host-kit**: `kuraa.notices` 2.0: raise and withdraw; the ways to tell. 1.0's listeners still served through a
  translation (0434). The background kit with §7.
- **page-kit**: raise and withdraw beside `notify`, which stays.
- **The manifest**: `notices.kinds`; `background` with §7.

## Steps

1. The kits and the manifest's kinds; `kuraa.notices` 2.0, 1.0 translated.
2. The core: each device's list, the read state carried in the person's own space (Yours, 0429), the place over the
   page, the toast for passing ones.
3. Notifications, grown from System notifications: the system's notifications as a way to tell, the switches under
   the Notifications topic and on each component's page. Its list waits for the UI record.
4. The conditions moved (§5): sync, changes not kept, update, newer server, recovery key. The document's bars stay.
5. The comments' notifications worked out from changes, in the host half until §7 gives background parts.
6. If decided: §7, after R2's remainder; measured on the iPhone (a round's start and memory, against the whole host's).
7. If decided: §8, the push relay, the notice key, the notification extension.

## Not decided

- The list's look and use (UI and UX): next, in a record of its own.
- §7: the host in two stages, background parts, and the shelf for iOS's extensions.
- §8: pushed notices, and whether to ask Apple for the filtering entitlement.
- Where the read state is carried: a file of its own in Yours (it reaches a device through a server, whichever of the
  person's devices are on), or only between the person's devices as they meet (no history).
- Whether saying in the hello which kinds a person takes pushed is acceptable: the workspace's other devices learn it.

## Later

- Android, through FCM or UnifiedPush, once there is an Android app.
- Web Push, for a browser with no tab open.
- A digest, by mail or otherwise, as another way to tell.
- A widget reading the shelf's list.

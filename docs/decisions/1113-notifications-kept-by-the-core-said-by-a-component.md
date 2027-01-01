---
status: in progress
area: components
changes: [0351, 0391, 0400, 0628, 1009, 1084]
---
# 1113 · Notifications: kept by the core, said by a component, reaching a phone that sleeps

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1142](1142-ten-more-open-questions-templates-arrows-and-updates.md).
<!-- /made -->

> The owner (2026-12-30): *"I want to start thinking about a notifications framework, available to both core and
> components. How should it be organized, in core itself or as a component? I'd like to think first about data
> structure and then UI/UX."* Shown the split and the shape below, with three questions, and asked to explain each and
> recommend: *"1. Yes, and also we may need to start thinking about sub-host background processes for iOS, if needed,
> since the host is too big for quick processing. Anything you build should be based on extensibility more broadly. If
> we need a push notification architecture, think about that too. 2. Yes 3. Yes"*.

**Status: decided by the owner (2026-12-30), §8 as its step A alone. Step 1's kinds built, and step 2's list, not yet raised into. The list's look and use (UI and UX) are [1114](1114-notifications-shown-a-mark-its-list-and-one-bar.md)'s.**

Shown §7, §8 and four questions, the owner: *"8 feels quite complicated. Can it be simplified for the same
functionality, or is this design more robust?"*, and *"Otherwise, yes to 1"* (§7), *"do what you recommend for 3"*
(the read state in a file of its own in Yours) *"and that's fine for 4"* (the kinds a person takes pushed, said in the
hello). §8 is here in the simpler form that answer asked for; asked whether to decide it so, step A alone for now:
*"Yes. Then keep going"*.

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
  notifications, pushes (§8), grouping, the switches (§4).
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

*As built:* a key is its source's own in the workspace it is raised in, so the list's key has the workspace between
the two (`comments:field-notes:c_81f2`; of no workspace, `core::update`): a document's path, or a word like
`unpublished`, is the same in two workspaces, and one must not take the other's place. The kept form is
`NotificationKept`, as `Notification` is the browser's own.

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

  *As built:* what is seen is kept by key too, as what is dismissed is (`{ seen?, dismissed? }` for each key), not as
  a newest time for each source: each device works a notification out at a time of its own, so a time seen on one
  device says nothing of what another works out later, and one that syncs late would be older than the newest seen
  and never new.

  *As built, after a review (2026-12-30):* **the key and the time are the fact.** A notification says when its fact
  happened (`at`, as the data says it: an event that is kept must, a condition may), never later than now. What was
  seen or dismissed is the fact of that time: an event is new until seen at or after its time, and one dismissed at
  or after it is not taken again; the same key with a later time is news again; an event thirty days old is not
  kept. As first built the time was the moment a device raised it, so that a condition dismissed came back at each
  restart (its part raising it again looked like its being true again) and an event came back as new once what was
  made of it was forgotten. A condition that says no time is true since this device first raised it, which the list
  remembers past the part that raised it, until its source withdraws it: closed and raised again (the hub restarted,
  the workspace opened again, the component turned off and on) it is the one that was true, dismissed still; withdrawn
  and true again, another. An event's time is kept as its maker gave it, even a little ahead of this device's clock (up to ten
  minutes: clocks apart), and what is made of it is recorded from that time on, so that every device of the person's
  compares the same two numbers; as first built a time to come was taken as now, each device's own, and a comment
  from a clock running fast, dismissed on one device, came back on another that worked it out a moment later. Only a
  time further ahead, of an event or of what another device made of something, is taken as now.

  **Mended after a review (2026-12-31).** Which kinds are wanted is answered at once from the settings last read
  (`Notices.wants`), read again as they change, when the list and the icon's number are made again; an event of a
  kind not wanted is not taken into the list at all. The switch of before 1114 counts only where nothing was said
  for the kind since. A kept notification carries its key as given (`id`) beside its source and workspace, so
  nobody takes a list key apart. The deletions held are remembered by the list across a start, not asked anew.
  Tellings of the system go one after another, so *over* never overtakes *said*.

  **One way to the system (2026-12-31).** Everything said by the system comes from the list. A notice (`ctx.notice`,
  and the app's *update ready*) is a passing notification raised for its sayer, told and not kept; a render or a run
  of this device's that took half a minute is one of the core's, raised by the workspace's host
  (`host-conditions.ts`, `doneSaid`), where the Notifications component decided it before from an event of its own
  (`done`, in `kuraa.notices` still and told no more). The hosts' `notice` option and the hub's telling of notices
  beside the list are gone: the listeners hear what is new in the list, and what is over.

  Dismissed on one device, so on all: each device withdraws its system notification of that key as the read state
  reaches it. **Kept in a file of its own in Yours** (0429), so it reaches a device through a server whichever of the
  person's devices are on; apart from the settings' file, whose history stays small (1088).

  *As built:* each device writes a file of its own there (`notifications/<its key>/read.json`), so no two devices
  write one file and nothing is merged; a device takes the later of each entry across the files. A file is **sealed
  with the settings key** (0206, 0454), which the person's computers have and no server has: the store is kept by
  servers too, and the keys in it name workspaces, components and what a notification was about. And it is signed by
  its device and taken only where a key of the person's signed it, as each of their settings is and by the same
  signature (0673: the file is a setting as it is kept, under a name of its device's own, so the signers sign
  nothing new): a server could else say something was dismissed. In the store a key names its workspace by the
  workspace's own id (0394), the same on every device, and in a device's list by that device's name for it; what is
  of a workspace not shared is not carried, and what is of one not on a device is not taken there. A device's file
  only grows, but for what is thirty days old: what it cannot name now (a workspace's folder away) it does not take
  back. **A dismissal is written at once; what was only seen, with the next write there is** (the store moved, a
  workspace opened, something dismissed, the hub closing), so that looking through what is new is not a commit to
  the store for each: no timer. A device removed leaves its file, no longer taken: what was dismissed only there,
  and on no device that wrote since, is as it was before. *Known limits:* a browser on a server (a server device)
  has no settings key and signs nothing there, so what is seen there is not carried; nor is it where a hub only
  reads the store (0582). The files of devices long gone are cleared since [1142](1142-ten-more-open-questions-templates-arrows-and-updates.md).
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
- **Who delivers**: `kuraa.notices` 2.0 is a point for *ways to tell*: the system's notifications and pushes
  (§8) are two; another component may add one (mail, a chat service, a digest).
- **Who carries a push**: the relay's providers behind one interface: Apple's now, others once there is an app to
  push to.
- **Who shows the list**: a component, and one of several that may offer to (0417 §7).

## 7. The host in stages, and what runs beside it

**The problem.** A round woken in the background (0327) starts the whole host when the app is not running: 284 MB at
most in 0327's measurement, and the modules of every component. The owner: *"the host is too big for quick
processing"*. And iOS's extensions (a notification's, a widget's, sharing into Kuraa) are other processes, with tens
of MB: about 24 MB for a notification's, as developers measure it (Apple does not publish it). The host will never run
there.

**One host, started in two stages, on every device** (no phone special case):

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
note) that the host takes up at its next start. None is built until one is needed (§8's step B would be the first).

## 8. A visible push, plain first

**The problem.** A background push is a hint iOS may hold (§6). A *visible* push is not held that way: iOS shows it
even to an app swiped away. But 0400 holds that nothing of a workspace passes through a service of ours.

**What cannot be left out**, whatever the design: someone awake must decide that a sleeping phone's person is
concerned. So **the device whose commit it was pushes**: its background part works out notifications with `for` (§7);
it keeps its own person's, and asks the relay to push to the others' phones, where they say (in the hello, beside the
wake token) that they take that kind pushed, and are not linked to it now (one that is gets it by syncing). Only
devices you sync with hold your tokens, the relay limits each, and a person may take none.

**Step A: a visible push that says nothing.** The relay sends an alert push with fixed words the phone holds itself
(*Something new in Kuraa*), which also asks iOS to wake the app (`content-available`). Woken, the phone syncs, works
out the real notification, and puts it in the plain one's place. Not woken (swiped away, Low Power Mode), the plain
one stays, and a tap opens the app, which syncs. No key, no sealing, no extension, nothing new on the phone but the
words. The relay learns what it learns now: a token and a time.

**Step B, not decided, and only if A's plain words prove too little: the words sealed in the push.** The same push carries the
notification sealed to the phone (X-Wing, 0755; within APNs' 4 KB); an extension of the app's opens it and shows it
under its key. It needs three things A does not, none of which can be done without if the words are to be shown while
the host does not run: a key on the phone that the extension can reach (a notice key of its own, in a keychain group
shared with it), the extension (native, so a change to it is a whole-app update, 1049, and its format must be read
across versions), and Apple's filtering entitlement or the sender's care, as iOS does not let an extension drop a
notice. Where the extension fails, iOS shows the push's own words: A's. So A is B's fallback, and building A first
loses nothing.

**Left out of both** (in an earlier form of this section): the sending device's signature (the extension could not
check membership; the facts are the truth, and the phone's host withdraws a pushed notice no fact holds up), the
read state checked in the extension, and other providers than Apple's until there is an app to push to.

## Kits and versions

- **feature-kit**: the `Notification` above, beside today's `Notice` (kept, read as a passing event); `NOTICE_KINDS`
  becomes the core's declared kinds.
- **host-kit**: `kuraa.notices` 2.0: raise and withdraw; the ways to tell. 1.0's listeners still served through a
  translation (0434). The background kit with §7.
- **page-kit**: raise and withdraw beside `notify`, which stays.
- **The manifest**: `notices.kinds`; `background` with §7.

## Steps

1. The manifest's kinds: declared (`notices.kinds`), a notice of a kind its feature does not declare refused, the
   core's three its own (`done`, `sync`, `update`), each notice told to listeners with its kind as declared
   (`kuraa.host` 6.11, `kuraa.notices` 1.1). *Built.* The `Notification`, raising and withdrawing come with the list
   they are raised into (step 2); `kuraa.notices` 2.0 with 1.0 translated, with the ways to tell (step 3).
2. The core: each device's list, the read state carried in the person's own space (Yours, 0429), the place over the
   page, the toast for passing ones. *Built so far: what a notification is (feature-kit's `NotificationGiven`,
   `NotificationKept`), and the list (`notificationList.ts`): raised and withdrawn by key, events kept thirty days
   across restarts, conditions while their source says so, passing ones told and not kept; the hub's list, kept beside
   its list of workspaces, none on a server; a component's part raising into it and withdrawing (`ctx.notifications`,
   `kuraa.host` 6.11), its conditions over as the part closes, a workspace's as it closes, and all of a workspace's
   as it is taken off the device; what the person makes of each kept with the list (seen, dismissed), and taken in
   from another device's; the list given to its person's pages with it (`/hub/api/notifications`, seen, dismiss),
   which every open workspace's feed tells of its changes; the page reading it, and the mark from it (1114's step 1).
   The read state carried in the person's settings' store (`readCarried.ts`), each device's file signed by it.
   A notification's buttons answered by the part that raised it (`ctx.notifications.onAction`; the hub's
   `/hub/api/notifications/act`), and the place over the page: the one bar, for what is urgent (1114's step 2).
   After a review (2026-12-30): a notification's time its fact's, and a condition's since remembered; the read
   state's files sealed, never losing what they cannot name, a dismissal written at once and what was seen with the
   next write; the core's own handle (`coreNotifications`: its kinds, its buttons answered); what is new told to the
   notices' listeners as a notice is, so the system says it where Kuraa is not in front; `about.anchor` JSON, as
   the kit's; `group` taken out until the list draws groups (step 3); a nature or an importance misspelt refused.
   A notification's place in its document (`about.anchor`) is opened where it is given as a search match says one
   (its line and the words there, found again in the document as it is then: offsets would be moved by any edit
   before them meanwhile, as the first trial showed, the document's id having been written into its header); the
   comments' give their passage so, a reply's the comment's it answers.
   Left to the steps they belong with: today's bars moved into it (step 4); the note in the corner for what is new or
   passing, with the other ways to tell (step 3).*
3. Notifications, grown from System notifications: the system's notifications as a way to tell, the switches under
   the Notifications topic and on each component's page. Its list waits for the UI record. *Of this, built: the list
   (1114's step 3), the component's through `shell.notifications` and `kuraa.page.notifications`. The switches of the kinds, from the manifests, one of your settings
   and the core's to keep and draw, and a kind turned off none at all (1114's step 6). The device's one switch too. `kuraa.notices` stays at 1.x (1.2): the `sync` event is told no more and `over` is new, which a listener of before takes without change, so no 2.0 was needed.*
4. The conditions moved (§5): sync, changes not kept, update, newer server, recovery key. The document's bars stay.
   *Built, of 1114's table: deletions made outside the app held for an answer (0821) and this device's history
   damaged (0826), raised by the workspace's host itself as the core's (`host-conditions.ts`), of a kind of the
   core's for what needs you (`needs`): urgent conditions, in the one bar wherever the person is on the device,
   naming the workspace where it is another; the held ones with Delete for everyone and Put them back, answered by
   the host; more files gone since is a later fact, so that one dismissed asks again. Their two bars, and the page's
   asking for them every few seconds, are gone. The words are the host's, in English (the page's were the language
   pack's): as for every notification, under Later. Which files are held is said by the first three names and how
   many more, not all of them. Many files deleted on another device (0822) are an event of the core's kind
   `deletions`, saying who deleted them and where they went, with Put them back for everyone (0824), answered by
   the host and then over; said by the system where Kuraa is not in front, as any event; which were told is kept
   beside what is put away, so that the button still works after the host closed and opened again. Its bar, its OK
   and its question every few seconds are gone. Changes of yours not kept (1084) are in the one bar as one of the
   window's own that wait, with the update and the recovery key (`ownNotifications.ts`: each a key, its words and
   its buttons, done by the window): the window's, not the hub's, because what was seen of them is this browser's,
   one answer with the document's own bar, and See them… is a dialog of the window's; urgent, so in the bar, with
   See them… and Dismiss as before, and not said of the document open. The rule that comes of it: who knows the
   fact and answers its buttons raises it, a workspace's host or the window, and the person sees one list either
   way. Separate copies, a claim of ownership and a backup wanted are the workspace's host's, as the
   core's conditions (1114's step 2): it knows them with no page open, and only their buttons are the window's. Sync trouble that has lasted an hour is the core's condition, raised by the hub as it looks
   (1114's step 2). Your recovery key on this device only is the hub's condition (owner, 2026-12-30), of no
   workspace (`core::recovery`, of the kind that needs you): raised and withdrawn wherever the hub reads who you
   are (at its start, as the window asks, as the key is saved), so dismissed it stays dismissed and the system says
   it once; its Save it… is the window's to do, as it opens Settings (`windowAnswers` in App.vue: the buttons of the
   hub's own that open something of the window's). An update stays the window's: it is the app's, and what its
   buttons do is this window's. The host's routes the moved bars asked (deletions held, deleted elsewhere,
   the history's check) are gone: their facts are in the list and their buttons answered there. A server you run
   (its owner, or an admin) that says a newer release it could take (0951) is a condition of the core's too
   (`core::server-newer/<its key>`, of the kind `update`), while it says so; See it… is the window's, its own view in
   Settings › You, where Update… is. The hub's part of it is tried by no test with a server (the words and the
   window's answer are).*
5. The comments' notifications worked out from changes, in the host half until §7 gives background parts. *Built:
   someone else's comment on a document of yours, and their reply to a comment of yours, raised from what a merge
   brings (as the notice of 0391 was worked out), each an event of its own: its key the comment's id, its time the
   comment's, about its document, by the person whose file it is in; one taken back there withdrawn here. Not one
   for each document with a count, which two devices that sync at different moments would work out differently. The
   list shows them under their document; the hub tells what is new to the notices' listeners once for each thing
   it is about, of what a part raises together (the newest's words, under one tag), so a merge that brings five
   comments on a document is one line from the system as before, without its count. Comments needs `kuraa.host`
   6.11. Known limit: a comment made more than thirty days before it reaches this device is not kept (§3).*
6. §7: R2's remainder; the host in two stages; background parts, the comments' first; a round's start and memory on
   the iPhone said beside the whole host's.
7. §8's step A: the relay's visible push and the sender's part.

## Not decided

- The list's look and use (UI and UX): next, in a record of its own. *Settled by [1114](1114-notifications-shown-a-mark-its-list-and-one-bar.md).*
- §8's step B, the words sealed in the push, with Apple's filtering entitlement asked for then: only if step A's
  plain words prove too little in use.

## Later

- Android, through FCM or UnifiedPush, once there is an Android app.
- Web Push, for a browser with no tab open.
- A digest, by mail or otherwise, as another way to tell.
- A widget reading the shelf's list.
- From the review of 2026-12-30, left as they are for now: a notification's words are those of the day it was raised
  (an event kept thirty days stays in the language it was said in); an event stays after its component is turned
  off, its buttons then answered by nobody ("Nothing here answers that now"); a button's answer has no time limit;
  a notification for named persons (`for`) raised before the host knows whose it is, is not listed.
- The files of devices long gone, in the store's `notifications/`, cleared. *Done in [1142](1142-ten-more-open-questions-templates-arrows-and-updates.md).*
- What a person saw in a browser on a server carried to their other devices (a server device has no settings key).

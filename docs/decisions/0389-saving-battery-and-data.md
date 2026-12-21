---
status: done
area: apps
---
# 0389 · Saving the device's battery and data

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0895](0895-a-testers-fifth-round-later-reports.md), [0985](0985-a-lost-device-looked-for-in-a-moment.md) and [0988](0988-the-catalogue-waits-for-the-budget.md).
<!-- /made -->

> The sixth of the owner's threads on mobile (2026-12-04): *one network and battery budget signal from the shell,
> through the platform's one interface* ([0369](0369-what-the-platform-offers.md), whose step 5 it is).

**Status: decided by the owner (2026-12-04, *Decided*, at the end): as recommended; built in the four steps.**

## What is asked

Kuraa does a good deal on its own schedule: it looks for a workspace's other devices, syncs with online copies,
rounds on reMarkable and Zotero, offers and waits for runs on other devices, downloads updates. On a computer plugged
in on its home network none of that matters. On a phone in Low Power Mode, or a laptop on a phone's hotspot, it does:
the system has told every app to hold back, and Kuraa does not hear it. No code reads any such signal today
(`navigator.onLine`, `navigator.connection`, the battery, Low Power Mode, a metered network: none).

What is wanted is one signal, given by the app around Kuraa (as 0369's services are), that everything paced on its own
reads, so that a device asked to save battery or data does, the same on every kind of device: a laptop in Low Power
Mode on a hotspot saves as a phone does, and a phone plugged in on Wi-Fi does not (0369, and the owner's rule: never
the kind of device).

## What spends today

Most of it is the **host's**, which runs whether a page is open or not:

| What | Where | How often now |
| --- | --- | --- |
| Looking for a workspace's missing devices (the DHT, the LAN) | `peers/reach.ts` | 15 s, 1, 2, 4, 8 min, then every 8 min while anyone is missing; a device away a day, every 6 h |
| Asking servers whether they hold this device's work (0112) | `peers/peers.ts` | every 60 s |
| What this device offers to run, said again (0368) | `peers/peers.ts` | every 5 min |
| Runs waiting for a device that is away, tried again (0368) | `peers/peers.ts` | every 60 s |
| Online copies: fetch, merge, push | `sync-git/online.ts` | every 5 min; a push 5 s after each commit |
| reMarkable notebooks, PDF links | `devices/notebooks.ts`, `pdf-links.ts` | rounds every 1–2 min, resting up to 15 min after failures; a news socket always open |
| Zotero links | `library/links.ts`, `references-zotero/stream.ts` | rounds every 60 s; a stream socket always open |
| A phone's background round (0327) | `KuraaApp.swift`, `host-bare/phone.ts` | asked of iOS every 15 min, 25 s each |

The **page's** own: online copies synced as a workspace opens and as the window comes to the front (`workspaceSync.ts`,
at most every 30 s), a workspace's link polled every 5 s (30 s hidden), the prefetcher opening rooms on a hover
(`navigation.ts`), a few panes' 10–60 s polls. The **desktop app's**: an update looked for every 4 h and downloaded at
once (`updates.rs`). A server's own checks are a server's: it is plugged in, and never saves.

Device-to-device sync itself is not paced: a change is announced as it is made and fetched at once. That stays so.

## What each platform tells

| | Low Power Mode, battery saver | On battery | A costly network (cellular, a hotspot) | Low Data Mode, Data Saver | Offline |
| --- | --- | --- | --- | --- | --- |
| **iOS** | `ProcessInfo.isLowPowerModeEnabled`, told when it changes | `UIDevice.batteryState` | `NWPathMonitor`'s `isExpensive` | its `isConstrained` | its `status` |
| **macOS** | `isLowPowerModeEnabled` (macOS 12) | IOKit's power source | `isExpensive` (an iPhone's hotspot) | `isConstrained` | `status` |
| **Windows** | battery saver (`GetSystemPowerStatus`) | the same | a metered connection (`ConnectionCost`) | Data Limit | the connection profile |
| **Linux** | power-profiles-daemon's `power-saver` | UPower's `OnBattery` | NetworkManager's `Metered` | none | NetworkManager |
| **A browser** | none | Chromium's `getBattery()` | none | Chromium's `navigator.connection.saveData` | `navigator.onLine` |

## What decides the design

- **Two kinds of saving, which slow different things.** Saving battery is fewer wake-ups: longer between rounds,
  sockets that may close. Saving data is fewer bytes: no large downloads (an update, a large file, 0355), no prefetching;
  small syncs go on, as a person's work must still reach their other devices. A phone in Low Power Mode on Wi-Fi saves
  the first; a laptop on a hotspot, plugged in, the second.
- **The system's word, and the person's.** Low Power Mode, battery saver, Low Data Mode and a metered network are the
  person's own choices or the system's, made for every app; Kuraa follows them. Being on battery alone is not: a laptop
  on battery is how a laptop is used, and the system turns Low Power Mode on (or asks to) as it runs low.
- **Most of it is the host's**, and goes on with no page open: the device's own host must hear it. Both apps already
  have their own channel to their host (the desktop app's pipe, the iOS app's Bare channel, 0369's *Decided* 1, kept
  for this); a host with no app around it (a server, `pnpm dev`, a host started from the command line) hears nothing,
  and saves nothing.
- **Never faked** (0369, *Decided* 2): a browser that cannot tell says nothing, and nothing is saved there, rather than
  a guess.

## Options

### The shape of the signal

- **A. The facts, to each who paces.** The platform service reports Low Power Mode, a costly network and the rest;
  each round decides what they mean for it. Every component then makes the same judgement again, and a third party's
  makes it differently.
- **B. One level, made by the core.** `normal`, `saving`, `minimal`, worked out once. Simple to read, but one level
  cannot say "save data, not battery", and the two slow different things.
- **C. The facts from the platform, one budget of two halves from the core (recommended).** The app reports the facts
  (a platform service, `device`); the core makes them a **budget**: `battery: 'spend' | 'save'`, `data: 'spend' |
  'save'`, and `online`. What is paced reads the budget, never the facts, so the judgement is made once, and a
  person's own setting (below) goes into it there. The facts stay in the contract for a component that wants them (a
  component that shows them).

### What saving does (the core's own, as proposed)

**Saving battery:**

- Looking for missing devices: the steps stretched to 1, 4, 15 min, then every 30 min (now every 8 min), and never
  while every device is there (as now). A network change still looks at once.
- Servers asked whether they hold this device's work every 5 min (now 60 s); what it offers to run, every 15 min (now
  5); waiting runs tried every 5 min (now 60 s).
- Online copies synced every 30 min (now 5), and as a workspace opens and the window comes to the front, as now. A
  push after a commit stays as it is: work leaves the device as soon as it can.
- reMarkable and Zotero rounds at their resting pace (15 min) from the start; their sockets kept (they are the cheap
  way to hear of a change).
- The page: a link polled every 30 s (now 5 s), panes' polls as when hidden; no prefetching on a hover.
- Runs and renders (0368): where another device of the person's can do one, sent there first, rather than done here.

**Saving data:**

- No update downloaded on its own (the desktop app): looked for, said, downloaded when the person asks or the network
  is not costly any more.
- No prefetching; large files (0355, if built) fetched only when opened.
- Online copies: fetched as a workspace opens and after a commit; not on a timer.
- Devices' sync, rounds and pushes go on: they are the person's own work, and small.

**Offline**: nothing tried that needs the internet (online copies, reMarkable, Zotero, lookups beyond the LAN) until
the network is back, then at once. A LAN still works offline, so the LAN goes on.

### The person's say

A setting of each device's own (a device's settings, never a workspace's: 0319), in Settings › This device: **Save
battery** and **Save data**, each *When the system asks* (the default), *Always*, or *Never*. *Always* lets a person
save on a device whose system cannot say (a browser on a hotspot); *Never*, keep a device fully in step whatever it is
told (a phone used as a workspace's always-on device, plugged in, in Low Power Mode by mistake).

### Where it is given

- **Page and host together (recommended).** The page's catalog gets the `device` service as any other (step 1 below);
  the app also tells its own host, over its channel, the same facts as they change, and the host makes its own budget
  for what it paces. Features' host halves read it from their context, as client halves read theirs: the first service
  0369's host side carries.
- **The page alone, telling its host.** The page would forward what it hears. Wrong: the host must hear it with no
  page open (a phone's background round, a desktop app whose window is closed to the menu bar).

## Recommendation

C, with saving as above, the person's say per device, given to the page and to the device's own host. Built in steps,
each merged on its own:

1. **The facts**: the platform contract's `device` service (1.6): `state()` and `onChange(fn)`, each fact present only
   where the device tells it. The desktop app on a Mac (Low Power Mode, `NWPathMonitor`), on Windows (battery saver,
   a metered connection), on Linux (UPower, NetworkManager); the iOS app's; a browser's (`navigator.onLine`,
   `connection.saveData`). Nothing paced yet.
2. **The budget, and the page**: the core's budget from the facts and the person's setting; the feature contract's
   `ctx.budget()` and `onBudget(fn)`; Settings › This device's two settings; the page's own pacing (a link's polling,
   the prefetcher, panes' polls).
3. **The host**: each app tells its own host the facts (a line on its channel); the host's budget; the feature
   contract's host side (`ctx.budget()` for host halves); the peers' pacing, online copies', reMarkable's and Zotero's
   rounds, runs sent elsewhere first.
4. **The desktop app's updates**: not downloaded on their own while data is saved.

## Questions for the owner

1. **The shape**: the facts from the platform, one budget of two halves (battery, data) made by the core, which is
   what everything paced reads (C)? Or one level (B), or the facts alone (A)? *Settled by [0389](0389-saving-battery-and-data.md).*
2. **What saving does**: the lists above, as the defaults? In particular: online copies every 30 min when saving
   battery, and no timer at all when saving data; an update not downloaded on a costly network; and **being on battery
   alone not counting** (only Low Power Mode or battery saver). *Settled by [0389](0389-saving-battery-and-data.md).*
3. **The person's say**: Save battery and Save data in Settings › This device, *When the system asks*, *Always*,
   *Never*? *Settled by [0389](0389-saving-battery-and-data.md).*
4. **Where**: the host side now, through each app's channel to its own host, as the first of 0369's host-side
   services (recommended), in the steps above? *Settled by [0389](0389-saving-battery-and-data.md).*

## Decided

The owner (2026-12-04), to the four questions: *"1. yes 2. yes, agreed 3. yes 4. yes"*.

1. **The shape**: C. The app reports the facts (the platform's `device` service); the core makes them one budget of
   two halves, `battery` and `data` (each `spend` or `save`), and `online`; everything paced on its own reads the
   budget.
2. **What saving does**: the lists above are the defaults, online copies every 30 min when saving battery and on no
   timer when saving data, no update downloaded on a costly network, and **being on battery alone does not count**:
   only Low Power Mode or battery saver.
3. **The person's say**: Save battery and Save data in Settings › This device, *When the system asks* (the default),
   *Always*, *Never*.
4. **Where**: the page and the device's own host, over each app's channel to it, in the four steps of the
   recommendation: the first of 0369's host-side services.

## Built

**Step 1: the facts** (the platform contract 1.6).

- **The contract**: `device` 1: `facts()` (`DeviceFacts`: `lowPower`, `onBattery`, `expensive`, `constrained`,
  `online`, each only where the device tells it) and `onChange(fn)`. From the app, it is asked once and then told of
  each change (the app's `device` `change`, as `menuBar`'s `choose`); none where the app cannot tell the page. Only
  what the contract names is taken, each a boolean. It may be given on both sides (`page`, `host`): the host's is step 3.
- **The page's own** (`webDevice`): `online` in every browser (`navigator.onLine`, its `online` and `offline` events);
  `constrained` where the browser tells Data Saver (Chromium's `navigator.connection.saveData`); `onBattery` where it
  tells the battery (Chromium's `getBattery()`). Low Power Mode and a costly network no browser tells: not said.
- **The desktop app on a Mac** reports `device`: Low Power Mode (`NSProcessInfo`, told by its notification when it
  changes) and the network's path (Network.framework's path monitor, through its C interface: offline, `expensive`
  for an iPhone's hotspot, `constrained` for Low Data Mode), the page told as they change; `device_facts` answers
  any page of the window's. **Windows and Linux report none yet** (battery saver and a metered connection, a power
  profile and NetworkManager's, for when they can be built and tried there); their webviews' own `navigator.onLine`
  stands in, as the page's tier.
- **The iOS app** reports `device`: Low Power Mode, the battery (`UIDevice`'s state: unplugged or not), and the
  network's path (`NWPathMonitor`), kept by one watcher (`DeviceWatch`) that the host is to hear too (step 3). Its
  page is told of changes for the first time: `window.kuraaPlatform.on`, as the desktop app's has it.
- **Nothing is paced by it yet**: the budget is step 2.
- **Tests**: `platform.test.ts` (asked once, told of changes, only the contract's facts; none without `listen`),
  `webPlatform.test.ts` (online everywhere, Data Saver and the battery where the browser has them), `tauri.spec.ts`
  (a Mac's report and facts). The path monitor's C interface was tried on its own first; the iPhone's facts not yet
  on a phone.

**Step 2: the budget, and the page** (the feature contract 4.13).

- **The budget** is the feature kit's (`budget.ts`), so the page and the host make it alike: `budgetOf(facts, choices)`
  gives `{ battery, data, online }`, each half `spend` or `save`. Battery is saved in Low Power Mode or battery saver,
  data on a costly network or in Low Data Mode; being on battery counts for nothing. *Always* and *Never* override
  what the system says; `online` is false only where the device says so.
- **The person's say** is a setting of the device's host (`saveBattery`, `saveData`: `system`, `always`, `never`),
  kept apart from the settings that open every workspace again: `GET` and `PUT /hub/api/saving`, the owner's alone,
  taken at once (nothing reopened, the page not reloaded); a general save keeps them, as it keeps the device's name.
  Shown in Settings › This computer as **Battery and data**, the two choices and what the device saves now, to the
  page that may change the host's settings; any other page follows its system alone.
- **The page's budget** (`useDeviceBudget`): the platform's `device` facts and the hub's choices, one budget for the
  page, provided to whatever is under it (`useBudget()`), told on only when it changes.
- **The feature contract** (4.13): `ctx.budget()` and `ctx.onBudget(fn)` for client halves, so a component paces
  what it does on its own as the core does; `spend` throughout where the app has no budget to give.
- **The page's own pacing**: an open link asked again every 30 s while saving battery, as while the window is hidden
  (5 s otherwise); a pane's sharing rules and links, and an embedded document's, every minute (10 s otherwise); no
  document fetched ahead on a hover while saving battery or data.
- **Tests**: the budget's rules (`feature-kit/test/budget.test.ts`), the page's budget (`client/test/budget.test.ts`:
  told only of a change, the hub's choices, none for a page not the owner's), the hub keeping the choices
  (`hub.test.ts`: kept, kept through a general save, a wrong value refused), and Settings
  (`preferences.spec.ts`: chosen, said, kept, no reload).

**Step 3: the host** (the feature contract 4.13's host side).

- **Told by its app**: the desktop shell tells its host the facts on its channel (a `device` line on its stdin, once
  the host has started and then as they change); the iOS app tells its Bare host the same, a JSON line on Bare's IPC,
  from the one watcher its pages hear (`DeviceWatch`). A host no app runs (a server, `pnpm host`) is told nothing:
  it spends, unless its choices say otherwise.
- **The host's budget** (`DeviceBudget`, `@kuraa/host`): the facts and the choices made one with the feature kit's
  `budgetOf`, as the page makes its own; the hub keeps one, puts the choices in as they are kept, gives it to every
  workspace's host, and says each change in its log ("this device saves battery now"). Each host hears it through
  a relay of its own, let go of as it closes.
- **The feature contract's host side** (4.13): `FeatureContext.budget()` and `onBudget(fn)`, and the same for person
  parts (`PersonContext`), with `roundDue(budget, last)` for a round on a clock: due whenever the clock says while
  spending, once a quarter of an hour (`RESTING_MS`) while saving battery, never offline. News of a change and a
  commit still start a round.
- **Paced by it, while saving battery** (`SAVING_BATTERY`): looking for missing devices at 1, 4, 15, then every
  30 minutes; whether servers hold this device's work every 5 minutes (else 1); what this device offers to run, every
  15 (else 5); runs waiting for an offline device, every 5 (else 1); online copies every 30 minutes (else 5); the
  Devices feature's notebook and PDF-link rounds and the Library's linked notes at their resting pace. Each clock
  reads its pace anew each time (`paced`) and starts its wait anew when the budget changes.
- **Online copies** are synced on their own by the host's clock now, not the sync component's (`everyMs` 0, as the
  command line already gave): on no clock while saving data or offline, and at once when the network is back or data
  may be spent again. A push after a commit goes as before.
- **Sent elsewhere first**, while saving battery: a chunk run, where a device of the workspace offers to run it (0368);
  a render, where one would make it, made here if none does.
- **Not paced**: the references watch's minute (it reads the person's key files, nothing over the network); lookups
  go on offline, as they are the LAN's too and the DHT's fail at once with no network.
- **Tests**: the budget and its clocks (`host/test/budget.test.ts`), `roundDue` (`feature-kit/test/budget.test.ts`),
  the hub's budget and its workspaces' hosts (`hub.test.ts`), online copies on no clock while saving data and at once
  after (`merging.test.ts`), a run and a render sent to a device that offers them first (`peers.test.ts`). The shells'
  channels typecheck; neither app's host has been told the facts on a device yet.

**Step 4: the desktop app's updates.**

- Looking on its own, the shell asks its host for the budget (`budget`, on its channel) before downloading: while
  data is saved, nothing is downloaded. The release is said in the updates window (*Kuraa 0.23.0 is out.*, why not
  downloaded), with **Download Now** and Later; looking because the person asked (Check for Updates) downloads as
  ever. A host that cannot say (not running, older) is taken as spending, as before this.
- Once data may be spent again (the network costs nothing, or the choice changed), the host tells the shell (`data`,
  unasked), which downloads the release it did not.
- **Tests**: the window's words and buttons (`update-view.test.ts`). The shell's asking and the host's telling
  typecheck; not tried on a costly network.

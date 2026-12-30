---
status: done
area: sync
---
# 0400 · Waking a phone to sync

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0969](0969-the-servers-limits-against-strangers.md), [0970](0970-what-a-device-serves-and-what-it-takes-first.md) and [1113](1113-notifications-kept-by-the-core-said-by-a-component.md).
<!-- /made -->

> The second of the mobile architecture threads (2026-12-04): waking a phone by a silent push, so that work done
> elsewhere reaches it, and its own leaves it, without waiting for iOS to choose a moment. After
> [0327](0327-a-phone-syncs-in-the-background.md) (a round when the system wakes the app) and
> [0389](0389-saving-battery-and-data.md) (what a device spends).

**Status: decided; built (steps 1–3), untried on a phone.** The owner chose A and B as recommended (below).

## What there is today

- **A round when iOS chooses** (0327): `BGAppRefreshTask`, about 30 seconds, asked for again no sooner than 15
  minutes after each round. iOS gives few to an app seldom opened, none under Low Power Mode or with Background App
  Refresh off, and the times are its own: an hour or more apart is usual. Between rounds a phone takes nobody's work
  and gives nobody its own; a server in the workspace ([0221](0221-a-host-on-phones.md)'s step 9) holds what the phone gave until the others come.
- **No longer task**: a first copy of a large workspace, or a long fetch, waits for the app to be opened.
- **Notifications** (0391) are local: the phone's host says them while it runs, which in the background is during a
  round. A comment on your document waits for the next round to be said.
- **The other devices know when they have work a phone lacks**: each knows the heads every device last said (the
  hello, `peers/link.ts`) and what it has committed since.

## What decides it

- **Only the app's publisher can push to it.** Apple's push service (APNs) takes a push for an app only from whoever
  holds a key of the app's team (a `.p8` token key, team 329R5JWLNS). A server someone runs for themselves, or any
  device of a workspace, cannot wake an App Store copy of Kuraa unless a service holding that key does it for them:
  there is no route that is the person's own.
- **A silent push is a hint, not an order.** A *background* push (`content-available: 1`, `apns-push-type:
  background`, priority 5) asks iOS to wake the app for about 30 seconds; iOS throttles them (Apple's guidance: no
  more than two or three an hour), holds them under Low Power Mode, and gives none to an app the person swiped away
  until they open it again. It needs no permission from the person and shows nothing.
- **Nothing of a workspace may pass through a service of ours.** Workspaces sync device to device (0221); a relay may
  learn that a phone is woken, never what for. An empty push says nothing, and is all a wake needs: the round that
  follows syncs over the devices' own links, as 0327's does.
- **Credentials are settings** ([0391](0391-the-platform-for-the-host.md)'s step 4): how to wake a phone is a device's own,
  told to the devices it syncs with, never written into a workspace's history (where it would outlive a member who
  left).
- **Prefer what exists**: the hello (0368's offers ride in it), the hints each device keeps of the others
  (`.git/kuraa/hints.json`), 0327's round, 0389's budget.
- **The shell may change**: the iOS app is moving to Tauri ([0399](0399-the-ios-app-on-tauri.md), in another
  branch); push is Swift either way (a Tauri plugin's on iOS is Swift), so what is said here holds for both.

## The options

### A · No push: better rounds from what iOS gives

Keep 0327's rounds, and add a **longer task while charging** (`BGProcessingTask`, minutes, when the phone is on
power and idle, often overnight): a first copy, a long fetch, everything a short round left. No service, nothing
new to run. A phone still learns of work only when iOS chooses. Worth doing whatever else is chosen; on its own it
leaves the thread's question unanswered.

### B · A wake relay run by Kuraa, woken by any device with work

A small service, run by the app's publisher (the owner), holding the push key:

1. **The phone registers** with the relay as its app starts (its APNs device token, which iOS gives without asking
   the person), and is given a **wake token**: a random secret naming that registration, nothing else. A new token
   whenever the phone asks (a device removed, a member gone), the old one forgotten.
2. **It tells the devices it syncs with**, in its hello: *wake me at `<relay>` with `<token>`* (an offer, [0368](0368-work-sent-to-a-device-that-can-do-it.md)'s
   word: never a right). Each keeps it in its hints, as it keeps a server's TCP address; nothing in git.
3. **A device with work the phone lacks wakes it**: after it commits something the phone has not seen (by the heads
   the phone last said), at most once every 20 minutes for each phone, it posts the wake token to the relay. A server
   in the workspace does the same, and as it is always on, it is usually the one that does. The relay sends an empty
   background push, at most a few an hour for each token whoever asks (Apple's budget, kept by the relay rather than
   spent and dropped).
4. **The phone, woken, does 0327's round.** Its own work goes out in the same round.

What the relay learns: a device token, the wake tokens it made, and when and from which address a wake was asked for.
Not which workspace, not which person, not which devices are in one (a wake token is the same whoever posts it). It
keeps nothing but the token pairs. What it costs the owner: a service always up, the `.p8` key on it, the Push
Notifications capability on the app's identifier, and someone to answer when Apple changes the rules. If it is down,
phones fall back to A.

### C · As B, but only servers wake phones

The relay's address and the wake tokens told only to a workspace's servers (0221's step 9), which wake phones as
they take work. Fewer senders, and a person's computers never call a service of ours. But most workspaces have no
server: for them it is A, which is most of the people the thread is for.

### D · Later, on top of B: notifications by push

A visible push for 0391's notices (a comment on yours) while the phone sleeps, its words sealed for the phone (a
notification service extension opens them on the phone; the relay and Apple see only sealed bytes). The extension is
a process of its own with little memory, so it cannot run the host; whoever sends must know what to say. Not now:
said so that B's relay is not built to rule it out.

## Where it would live (B)

- **The relay**: a mode of the server program the owner already runs (`kuraa-host relay --push`, beside the DHT
  relay of `peers/relay.ts`), speaking HTTP/2 to APNs through an established library (`@parse/node-apn` or `apns2`,
  weighed when built). Or a hosted function: fewer moving parts, a provider's account to keep.
- **The phone's app**: `registerForRemoteNotifications`, the token sent to its host over the app's channel (0391's
  `call`), `didReceiveRemoteNotification` starting 0327's round. The entitlement (`aps-environment`) in its
  signing; the background mode `remote-notification` beside `fetch`.
- **The host**: the wake token in the phone's hello (protocol version up), kept in hints, a sender that waits on
  0389's budget (none while the sender saves data), the relay's address a setting, Kuraa's by default (a
  person who builds the app with their own team runs their own).
- **The desktop app**: nothing (it is not woken; it runs). Android later: Firebase's messaging is the same shape, its
  own key.

## Recommendation

**A now, and B**, on every phone (never phones apart: a phone is the only device the system puts to sleep, so it is
the only one there is to wake). C leaves most workspaces out; D after B, if wanted.

## Questions for the owner

1. **A service run by you?** B needs one service only you can run (the push key is your team's), always up. Worth
   it, or A alone? *Settled by [0400](0400-waking-a-phone-to-sync.md).*
2. **Who wakes a phone?** Any device with work it lacks (recommended), or only a workspace's servers (C)? *Settled by [0400](0400-waking-a-phone-to-sync.md).*
3. **Where does the relay run?** A mode of the server program, on a server of yours (recommended), or a hosted
   function? *Settled by [0400](0400-waking-a-phone-to-sync.md).*
4. **The longer task while charging** (A's `BGProcessingTask`): build it now, whatever else is chosen? *Settled by [0400](0400-waking-a-phone-to-sync.md).*

## Decided

The owner (2026-12-04), to the four questions: *"1. yes 2. yes 3. yes 4. yes"*.

1. **A service run by the owner**: B, a wake relay holding the app's push key, beside A.
2. **Who wakes a phone**: any device with work it lacks, servers among them.
3. **Where the relay runs**: a mode of the server program, on a server of the owner's.
4. **The longer task while charging**: built now.

Built in this order: (1) the longer task while charging; (2) the relay; (3) the phone
registering, its wake token in its hello, and the devices that have work for it waking it.

## Built

### Step 1: the longer round while charging

- **The task** `org.kuraa.ios.sync-long` (`BGProcessingTask`: on power, with the network; the Info.plist's
  `UIBackgroundModes` gains `processing`), asked for as the app goes to the background and after each, no sooner than
  an hour on; registered with the system as the app starts (SwiftUI's `backgroundTask` has no such kind).
- **The round** is 0327's, with three minutes in place of 25 seconds (Bare's deadline): the host's round already ends
  once its devices are quiet, or at its deadline, so a short sync ends as soon as before, and a first copy or a long
  fetch has the time. Where the system takes the time back sooner, the round's wait ends and the host idles at its
  deadline, as 0327's does.

Untried on a phone: the system chooses when it runs (Xcode's debugger can start it by hand, with BGTaskScheduler's
`_simulateLaunchForTaskWithIdentifier:`).

### Step 2: the relay

- **On a server's web side** (`packages/server/src/push.ts`), where whoever runs it holds the app's push key:
  `kuraa-host server --web-domain … --push-key <file.p8> --push-key-id <id> --push-team <team>` (`--push-topic`, the
  app's bundle identifier, `org.kuraa.ios` by default). The web side already answers the iPhone app (a sign-in's
  approval) at a public HTTPS address, with its certificates and its count of tries from each address.
- **Three calls**, each a POST of JSON, from an app or a host, never a page (no cookie read): `/push/register`
  `{ device, sandbox?, renew? }` → `{ token }`, the same wake token for a push token until `renew` (the old one
  forgotten); `/push/wake` `{ token }` → 202 `{ woken: 'now' | 'later' }`, 404 for a token that names none (the
  device asking stops); `/push/forget` `{ token }`.
- **At most one push every 20 minutes for each wake token**, whoever asks: one asked for sooner is sent once at the
  end of that time. An empty background push (`apns2`, maintained, HTTP/2 through undici), to Apple's production
  service or, for an app built from Xcode (`sandbox`), its sandbox. A push token Apple says is no longer the app's is
  forgotten with its wake token.
- **Kept**: each wake token's push token and environment (`push-relay.json` in the server's folder, readable by
  whoever runs it alone), at most 200,000, the oldest let go of first. Not who asks, nor for which workspace.

Untried against Apple's service: no push key is on a server yet. Tried with a stand-in for Apple's (push.test.ts).

### Step 3: the phone woken

- **A build that can be woken**: `KURAA_WAKE_RELAY=https://… node apps/ios/build.mjs …` (the relay's web address).
  Only such a build asks for the push entitlement (`aps-environment`: `development` from Xcode, `production` for an
  archive), the `remote-notification` background mode, and puts the relay in its Info.plist (`KuraaWakeRelay`,
  `KuraaPushSandbox`). A build without it has no push at all, so builds signed today, whose profiles lack push, are
  as they were.
- **Registering**: the app registers for background pushes as it starts (no permission asked: they show nothing).
  The platform reports `wake` (contract 1.12, the host's side alone) where it was given a relay;
  `wake.registration()` gives `{ relay, device, sandbox }` once the system has given a push token, within 30 seconds,
  null where it gives none (the Simulator, push off). The host (`hub.ts`) registers with the relay
  (`/push/register`), and tries again every 30 minutes until it can.
- **Told in hellos**: the phone's hello to each paired device in a workspace carries `wake: { relay, token }`
  (optional; no protocol change). Each keeps it in its hints (`.git/kuraa/hints.json`, `wakes`, never in git),
  with the branches the phone last said it had, from its hello and its refs; a hello without it forgets it.
- **Woken**: as a device's branches move (its own work, or work it took in), each phone away (not connected) whose
  branches lack them is asked for at the relay, at most once every 20 minutes by that device; the relay keeps its own
  20 minutes across devices. A relay that knows the token no more (404): forgotten. Any device does it, servers
  among them (question 2).
- **The push**: an empty background push wakes the app, which does a round (0327's) and tells the system it is done.

Each workspace's peers read the wake address as they start (a peer option from the hub), whenever that is, and are
told again as it changes. Left as it is: the wake token is not renewed when a member is removed. A removed
member keeps a token that can only wake the phone, at most once every 20 minutes; the phone then syncs only with the
devices that still let it in. Renewing it would tell every other device a new token, for little. Tried in tests (wake.test.ts, push.test.ts); nothing tried on a phone:
no push key is on a server yet, and the app's identifier needs Push Notifications turned on in Apple's developer
account first.

# 0479 · Several people signed in at once on one device

Changes [0402](0402-signing-out-of-a-device.md) (*one person signed in at a time*, *several at once left for later*) and
narrows [0136](0136-what-a-review-of-the-whole-application-found.md)'s *one app to a data folder*: still one app, now
with a hub for each person signed in. Keeps 0402's option A (nothing sealed) and
[0454](0454-one-place-holds-your-identity.md) (one place holds your identity).

**Status: decided by the owner (2026-12-07); being built, in the steps below: steps 1 and 2 built.**

## Why

Asked by the owner: *"What would it take to have multiple users signed in simultaneously, in the same macos user
account?"* Today two people at one login take turns: switching closes one person's hub (every edit written and
committed) and starts the other's, and only the person signed in syncs. Separate logins on a computer already run side
by side, each with its own `~/.kuraa`, app data and Keychain; this is for people sharing one login, or a device with no
logins of its own.

0402 left it for later because *"it would need keys usable while their person is away"*. Under option A nothing is
sealed, and syncing in the background uses each person's signing key on this device, never their identity's key (0454),
so nothing stands in the way of that.

## Decided

The owner's words are quoted; the rest is how it is to be built.

- **On every device, phones too**: *"For phones too."* (As 0221 has it for what a device holds: never phones apart.)
- **The system's search holds everyone's documents, each tagged by person**: *"index everyone, tagged by person. We may,
  at another time, want to password protect users files, but that will take some thinking."*
- **A second person signs in from the app's menus**: *"That sounds fine. A user menu wouldn't be bad either. We're not
  really using the menu bar much yet."*

### Each person signed in has a hub of their own, all in one process

- `people.json` says **who is signed in**, a list in place of the one person. A device written before this reads as that
  one person signed in.
- **Each hub started with its person's folder, never with a value set for the whole process.** Today `DeviceHub` sets
  `KURAA_PERSON` before starting a hub, and about ten places in the host read it through `personFile()` (`person.ts`'s
  defaults, `peers/self.ts`, `sealing.ts`, `credentials.ts`, `credentialed.ts`, `kept-files.ts`, `hub.ts`, `http.ts`).
  These take the folder from the hub's own options instead. `KURAA_PERSON` stays what a host with one person is given:
  the command line, `pnpm dev`, the tests and `pnpm try`.
- **One process holds every hub**, the computer's as the phone's. An iPhone app may not start programs of its own, so
  its hubs share one worklet whatever the computer does. One way for both keeps one implementation, and a server's seats
  already run several people's hubs in one process (0170).
- **Each hub has its own address and access code.** The window's (the app's one window until step 4) keeps the address
  and code the app has always had, whoever is signed in there, so a switch only loads its page again. Each person signed
  in beside it has their own, kept in their data (`hub-address.json` there; on a phone a port and code chosen as it
  starts). Two origins also keep each person's page storage apart, alongside 0173's `scope`.
- **One hub to a folder**: two hubs working in one folder is what 0136 ended. Each person's workspaces are in their own
  folder already (0402), but **Open a folder…** could name one another person's hub has open. It is refused there,
  saying whose it is. Two people who are both members of a workspace each keep a copy of their own, which sync with
  each other as two devices would.
- **What the device saves is the device's** (0389's budget and memory). Where memory runs short, the hub of someone whose
  window is not in front is closed first, as quitting closes it, and started again when their window is shown or at the
  next background round. This applies on every device.
- **What is the device's stays one**: the DHT nodes, the components folder, logs. The relay key (`relay.json`) is to
  be checked in step 1. If two hubs cannot use one key at once, each person gets one of their own, kept beside their
  identity.

### Signing in and out

- **Signing out signs out one person**: their hub closes and the others go on. 0402's dialog (Remove my workspaces,
  Delete my keys) is unchanged. With no one signed in, the app shows *Who is using Kuraa?*, as now.
- **Signing someone in** (a name kept here, *I use Kuraa on another device*, *I am new to Kuraa*) starts their hub
  beside the others' and opens their window.
- **Closing a person's window does not sign them out**: they go on syncing while the app runs, as the one window does
  now, and their window comes back from the menus. Quitting, restarting to update and the closing page (0412) cover
  every hub. Open at login (0244) starts everyone signed in.

### The menus

- **A People menu in the app's menu bar** (the *user menu*), on computers:
  - everyone signed in, the person of the window in front ticked; choosing one brings their window forward;
  - **New window as** with everyone kept here but not signed in, and **Someone new…** (*Who is using Kuraa?*'s other
    two ways);
  - **Sign out…** for the person of the window in front.
- **The same under your name in the page's header menu**, on every device: the others signed in, to switch to, and
  **Sign in someone else…**.
- **The menu-bar icon's menu** (0244) lists everyone signed in, each opening their window.
- **A window says whose it is** where more than one person is signed in: their name in its title, and their colour.

### A phone

- **One window, everyone's hubs running**: switching from the header menu shows the other person's page at once, with
  nothing closed. Several windows on an iPad (a scene for each person) are left for later: the iOS app makes one
  window (`mobile.rs`, 0399).
- **Background rounds and push wake** (0327, 0400) sync everyone signed in. The wake relay still holds the phone's one
  push token, now for everyone's workspaces.
- **The Files app shows everyone signed in's workspaces**, each other person's in their folder by name (0402), and a
  signed-out person's out of sight, as now.

### The device's services, by person

- **The system's search** (CoreSpotlight) holds the documents of everyone signed in, each item tagged by person (its
  domain is the person's folder), in place of 0402's one owner cleared at each switch. Signing out takes that person's
  items out, by their domain. A result opens in its person's window.
- **Notifications** carry their person: clicking one opens it in their window. Signing out clears theirs, as now.
- **`kuraa:` links, Shortcuts and a folder opened from another app** (`--open`, a second launch) go to the person whose
  list has that workspace. Where several people have it, the window in front wins if its person is one of them; otherwise
  the app asks whose. A folder no one has opens for the window in front.
- **Credentials and the identity in the key store** are named by person already (0402, 0454): nothing changes.

## What this leaves

- **Keeping people's files from each other at one login** (a password on a person, 0402's option B): *"that will take
  some thinking"*. Under A, anyone at the login can open everyone's folders and choose anyone's name. Indexing everyone
  in the system's search adds nothing to that.
- **Several windows for one person**: one window each, as now.

## Steps

Each a merge of its own.

1. **A hub's person given, not read from the process**. *Built.* `HubOptions.personFile`, the person's identity
   file, given by `DeviceHub` (`PersonStart.file`) in place of setting `KURAA_PERSON`, and passed on to everything the
   hub starts: each workspace's host (`HostOptions.personFile`, `personFileOf`), its peers (`PeerOptions.personFile`,
   to the node, joining and copying from a device), your settings' keys, workspaces and servers. The hub acts on its
   person through `personAt(file)`, person.ts's acts bound to that file, and http.ts's identity routes through the same,
   bound to their host's person. The settings key and box key (`sealing.ts`) take the person's file, their caches
   kept by it. Names in the key store follow from where a thing is kept: each of the device's people is registered with
   their folder's prefix as their hub starts (`personHere`), so a credential's or identity's name is its person's prefix
   and its path from their folder (`keyStorePlace`), in place of one prefix set for the whole process. A device that
   keeps people (`DeviceHub` with `people`) says so (`severalPeople`): `personFile()` is refused from then on, so a
   reader left out fails at once instead of acting as the first person; `homePersonFile()` says where the first
   person's is. Tested with two people's hubs in one process (`peopleAtOnce.test.ts`): their identities, signing keys,
   settings and box keys, credentials and key-store names each their own, a workspace synced between them.
   - **Found on the way**: `DeviceHub` setting `KURAA_PERSON` made every app's host take itself for development
     (`identityUnderApp`'s default), so since 0402 the identity's key stayed in `person.json` on the desktop and the
     phone, never in the key store 0454 decided. No longer set, the key moves to the key store as it is next read.
   - **The relay key** (`relay.json`) is the command line's own relay's (`kuraa relay`) alone; the relays hubs offer are
     shared within a process already (`relay.ts`, by DHT), so two hubs need nothing more.
   - **Left for step 2**, as only one hub runs until then: the git program (`useGitProgram`, a person's preference) and
     the key store's log are still set for the whole process by the hub that starts last (the git program done in step 2).
2. **Several people signed in**. *Built.* `people.json` keeps `signedIn`, the window's person, and `also`, those
   signed in beside them (`DevicePeople.signInAlso`, `signOutAlso`, `alsoSignedIn`): only someone whose keys are here,
   never someone forgotten while signed in, and a record written before reads as the window's person alone. `DeviceHub`
   starts the window's hub, then each of theirs (`PersonStart.alongside`, `alongside`, `all()`); choosing someone beside
   for the window closes their hub there first, and a hub beside the window signs out its own person alone. A page asks
   for someone beside it with `POST /hub/api/people/also`, answered with their hub's address and access code, and
   `GET /hub/api/people` says `alongside` on theirs. **One hub to a folder**: a workspace's folder open in one hub is
   refused in another, as it opens or is added (409), saying whose it is. **Memory short** (`DeviceHubOptions.memory`,
   0401): the hubs beside the window close, every edit written and committed, their people still signed in, and start
   again ten minutes after memory was last short (`wake`). The desktop app and the phone stop, save and keep every hub
   at quitting and suspending. **The git program** (0283) is each hub's own (`HostOptions.gitProgram`, from its
   person's settings; `repositoryAt`'s `program`), no longer set for the whole process as a hub starts.
   - **Left for step 3**: the key store's log is still the process's, as the last hub set it.
3. **The device's services by person**: the system's search tagged, notifications, links, Shortcuts and `--open`
   routed, a phone's rounds and push wake for everyone signed in, the Files app.
4. **Computers**: a window for each person (`shell.rs`, `tray.rs`), the People menu, the menu-bar icon's list, quit,
   update and open at login for every hub.
5. **The page**: the header menu's people, **Sign in someone else…**, switching on a phone, a window's name and colour.
   The wiki's page on people and devices updated.

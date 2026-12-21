---
status: in progress
area: people
changes: [0136, 0402]
---
# 0479 · Several people signed in at once on one device

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0500](0500-people-out-of-the-workspace-picker.md), [0554](0554-the-accounts-menu.md), [0637](0637-someone-new-starts-afresh.md), [0675](0675-someone-new-closed-is-gone.md), [0690](0690-people-on-a-device-not-in-settings.md), [0705](0705-every-person-in-a-folder-of-their-own.md), [0715](0715-the-computers-login-is-the-boundary-between-people.md), [0719](0719-a-person-made-with-their-file.md) and [1002](1002-a-testers-reports-of-21-december.md).
<!-- /made -->

Changes [0402](0402-signing-out-of-a-device.md) (*one person signed in at a time*, *several at once left for later*) and
narrows [0136](0136-what-a-review-of-the-whole-application-found.md)'s *one app to a data folder*: still one app, now
with a hub for each person signed in. Keeps 0402's option A (nothing sealed) and
[0454](0454-one-place-holds-your-identity.md) (one place holds your identity).

**Status: decided by the owner (2026-12-07); being built, in the steps below: steps 1 to 3 built.**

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
  **Sign in someone else…**. *Moved to Settings › You, beside Sign out…, by
  [0500](0500-people-out-of-the-workspace-picker.md): the header's menu picks workspaces alone.*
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
  in the system's search adds nothing to that. *Settled by
  [0715](0715-the-computers-login-is-the-boundary-between-people.md): the login is the boundary, and people kept from
  each other use logins of their own; no password on a person.*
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
3. **The device's services by person**. *Built.* Whose a thing is, as the system is told, is a word: the person's
   folder, the first person's `first` (`personTag`).
   - **The system's search**: each person's record in their own data (the first person's where the device's was), its
     documents given as theirs (`SearchItem.person`; their domain in the index `<person>.<workspace>`, their link
     `kuraa://open?…&person=`), and theirs alone cleared as they sign out or their folder becomes another's
     (`clear(person)`, `forget` and `remove` by person: platform.searchIndex 1.1, on a Mac and an iPhone). A record from
     before (version 1) has each of its workspaces taken out as it was given, by its id, once.
   - **Notifications**: each says whose it is (`SystemNotification.person`, and in what a click opens), known in the
     system's centre by its person's (`kuraa-tag:<person>:<tag>`, so a tag is theirs alone), and theirs alone taken away
     as they sign out (`clear(person)`, as the centre lists them: platform.notify 1.2).
   - **Links, search results and notifications clicked** go to the page in the window, which asks its hub whose they
     are (`GET /hub/api/people/whose`, by the person they say, else by the workspace they name): this window's person's
     open as before; someone else's signed in here is not opened in this person's (a workspace of the same id or name)
     but said to be theirs. Opening it in their window is step 4's, as their window is.
   - **A phone**: a background round (0327) and a push's wake (0400) sync everyone signed in, side by side in the time
     given; everyone signed in keeps their workspaces in the Files app, those signed out none, and someone signed out
     beside the window's person has theirs put out of sight at once (`DeviceHubOptions.signedOut`).
   - **The key store's log** is each person's: their hub's, where what the store does with theirs is said
     (`personHere`'s log, `systemKeyStore(path)`).
   - **Left for step 4**: `--open` and a second launch add a folder to the window's person's list (refused, naming
     whose, where someone else signed in has it open: step 2), and the app's update notice is the window's person's.
   - **Found on the way**: the page took the first person listed as signed in for its own, wrong once several are; it
     now reads whose its window is (`signedIn`).
4. **Computers**. *Built.* The host tells the shell who is signed in as it changes (`DeviceHubOptions.changed`, its
   `people` event: the window's person, those beside with their hub's address and code, those kept here not signed
   in), and the shell (`people.rs`) keeps a window for each person beside (`person-<tag>`), loading their hub's page
   alone (its own origin, the address and code in the page's fragment), made as the main one is
   (`desktop::kuraa_window`).
   - **Their windows**: someone signed in from the menus has theirs shown; those signed in as the app starts are shown
     as the main window is (out of sight when it starts at login in the menu bar). Closing one hides it, its person
     still signed in and syncing; signing out closes it; quitting and restarting to update close them all, after every
     hub is stopped and saved (step 2). Its title says whose it is where more than one person is signed in.
   - **The People menu** in the menu bar: everyone signed in, the person of the window in front ticked, each bringing
     their window forward; **New Window As** with everyone kept here not signed in, signing them in beside and opening
     their window; **Sign Out…**, Settings › You (0484) in the window in front.
   - **The menu-bar icon's menu** (0244) lists everyone signed in where there are several, each opening their window.
     The app leaves the Dock only once none of its windows is shown.
   - **To the right window**: a notification clicked and a search result or link saying whose it is (step 3) go to
     their person's window; the menu bar's page items, reload and developer tools to the window in front; the device's
     facts and the update notices to every window. A person's window may not quit the app (`leave`), and its *home*
     loads their hub's page again.
   - **Left for step 5**: **Someone new…** (the welcome's other two ways, from the page), a window's colour.
   - **Left for later**: a person's window comes back hidden after a restart to update (the main one alone is
     remembered as shown); `--open` and a second launch still go to the window's person; the page's menu items (0384's
     menu bar) are the app's, so the last page to set them wins. None of it tried yet in the app itself.
5. **The page, on computers**. *Built.* Where the app has a window for each person (`GET /hub/api/people`'s
   `windows`, a computer's):
   - **The header's menu** (the workspaces', above Settings…) lists everyone signed in where several are, the window's
     person ticked, each other bringing their window forward (`POST /hub/api/people/show`, the app told
     `show-person`); then **Sign in someone else…**: those kept here with their keys, or **Someone new**, signed in
     beside the others (`/people/also`, `/people/new`), their window opened by the app as their hub starts.
   - **Someone new** (here, and the People menu's **New Window As › Someone New…**): a folder of no one's signed in
     beside the others (`DevicePeople.signInNew`), never one another person is using or someone new is in, whose hub's
     welcome makes them (its *Who is using Kuraa?* without those signed in already, who have windows of their own).
     Someone new who leaves before saying who they are is signed out as the app next starts, their folder free again (let go of since [0637](0637-someone-new-starts-afresh.md), never given to the next).
   - **Found in use** (2026-12-08): a window whose hub memory had closed said *Cannot reach the host* with nothing to
     bring it back, and its Sign Out… was in that same unreachable page; a second **Someone New…** made a second
     someone new beside the first. Now the shell tells the host whose window is in front (`DeviceHub.front`): theirs is
     kept while memory is short, as decided above, and one closed is started again as its window comes forward, its page
     loaded again once the hub is back. Sign Out… starts it first, then opens Settings › You there; someone new who has
     not said who they are is signed out at once (`signOutNew`), with nothing to choose. **Someone new** asked for while
     someone new is signed in brings back theirs rather than making another.
   - **A window says whose it is**: their name in its title, said again as they are made or named (the hub telling the
     app, `PeopleOnHub.named`), and a thin band of their colour along the page's top, where several are signed in.
   - The wiki's page on the desktop app says it.
6. **Switching on a phone**. *Built; the Swift only parsed here, untried on an iPhone.* Where the app shows everyone's
   page in its one window (`DeviceHubOptions.oneWindow`, `GET /hub/api/people`'s `switches`):
   - **The header's menu** is the computer's (step 5), choosing someone loading their page in the window
     (`GET /hub/api/people/page?folder=`, their hub's address and code); someone signed in from **Sign in someone
     else…** is shown at once, at their page. Signing out of a page beside the window's person's goes to the window's
     person's page (`/people/page` without a folder), as nothing takes its place.
   - **Each person's address kept**: someone signed in beside has their hub's port and code kept in their data
     (`hub-address.json`, as on a computer), so their page keeps what it keeps by its address from one start to the
     next.
   - **The app answers each page**: the phone's host tells it the pages of everyone signed in as they change (`pages`),
     and the plugin answers the platform's calls from any of them (`KuraaHost.pagePorts`), not only from the app's own
     page.
   - **Left for later**: the app starts at the window's person's page whoever was shown last; a link, a search result or
     a notification of someone else's says whose it is (step 3) rather than switching to their page.

**Found in the Simulator (2026-12-08):** a phone signing in by its words (Add a device… typed on the computer, 0454)
kept your identity and then failed at the settings key the answer carries: `keepSealKey` was called with no person's
file, and on a device that keeps its people the default refuses (*whose keys are these?*). The answer threw, the
computer was told *the other device did not finish*, and a minute later the phone made a store of your settings of its
own instead of taking yours. Both routes that keep that key (a device vouched for; an identity's line pasted) now give
the host's person's file, as the hub's own sign-in already did.

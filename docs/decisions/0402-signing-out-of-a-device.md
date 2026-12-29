---
status: done
area: people
---
# 0402 · Signing out of a device, and several people on one

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0433](0433-your-devices-and-a-device-removed-comes-back.md), [0479](0479-several-people-signed-in-at-once.md), [0637](0637-someone-new-starts-afresh.md), [0705](0705-every-person-in-a-folder-of-their-own.md), [0761](0761-a-recovery-key-of-fixed-length.md), [1002](1002-a-testers-reports-of-21-december.md) and [1091](1091-a-device-that-let-versions-go-holds-not-all.md).
<!-- /made -->

> Asked by the owner (2026-12-05): a way to sign out of Kuraa on a computer or a phone, so that several people can
> use one device, if only by one signing out and another signing in. Builds on [0170](0170-signing-in-to-a-server-from-a-browser.md)
> (a server's seats: several people on one machine, each a hub of their own), [0173](0173-each-person-their-own-storage-in-a-browser.md)
> (a browser's storage kept by person, forgotten on signing out) and [0386](0386-welcome-signs-you-in-from-another-device.md)
> (signing in on a device from another device's words).

**Status: decided by the owner (2026-12-05): option A, with deleting your keys (C) offered on signing out. Built:
steps 1 to 3 (the device made for several people; signing out and in; deleting your keys).** The server's seats
are unchanged. *One person signed in at a time* is changed by [0479](0479-several-people-signed-in-at-once.md):
several at once, each with a hub of their own.

## What there is today

- **A browser seat on a server can sign out.** Settings › You › **Sign out** ends the session and goes back to the
  sign-in page, which forgets what the browser kept for the seat (0173). The server's `/auth/` page also has **Sign
  out everywhere else**. On a computer marked as shared, the page signs itself out after 30 minutes untouched. The
  server already holds several people: each seat has its own folder, identity or vouched key, signing key, settings'
  store, workspaces and sessions (`packages/server/src/seats.ts`), and its own hub, started when they sign in and
  stopped a while after their last request.
- **A computer or a phone cannot sign out.** Its host is one person (0035: *every host is one person, still*). Their
  identity, recovery key, signing key and settings' store are kept in one folder, `~/.kuraa/` on a computer
  (`personFile()`, or `KURAA_PERSON`) and the app's own folder on a phone (`phone.ts`). The app's data folder
  (`preferences.json`, the list of workspaces) and the workspaces folder (`~/Kuraa Workspaces`, or Documents on an
  iPhone, which the Files app shows) are the device's, with no person in their paths. The rest is the person's:
  their credentials (each by its path from the person's folder, in the system's key store under the service
  `Kuraa`, 0391), the page's storage on the device's own host (scope `''`, 0173), the system's search index
  (CoreSpotlight, 0391), and the phone's background rounds and push wake (0327, 0400).
- **What comes close:** signing in from another device replaces the identity here (0386, Settings › You), but the
  device is never left with no one. *Remove this device from this workspace* stops syncing one workspace, and *Leave*
  takes you out of it everywhere. **Block…**, from another of your devices, drops a lost device's key for good. A
  computer's own logins already keep people apart: each login has its own `~/.kuraa`, app data and workspaces.

## What decides it

- **One login, several people.** Separate logins on a computer already work, and they are the only thing that keeps
  one person's files from another's there. This record is for a device shared under one login, or one with no
  logins of its own: a family iPad, a lab Mac, a phone handed over.
- **What signing out protects.** It can keep someone out of *Kuraa as you*: your identity, your signing key, syncing
  in your name, your credentials, your settings, what the page kept. On a computer it cannot keep them out of your
  files. Workspaces are plain folders, and anyone at the same login can open them in the Finder. On an iPhone it
  can, because only Kuraa reads the app's own folder. Only Documents is shown in the Files app.
- **Keys left on the device are keys anyone at the device has**, unless something they don't know seals them. Today
  `person.json` is a file readable by the login (mode 600, which keeps out other logins, not other people at this
  one).
- **Signing in again.** Signing in from another device's words (0386) or with the recovery key works already. Someone
  with only this device, whose recovery key is not saved elsewhere (`recoverySaved`), would have no way back in if
  signing out removed their identity.
- **The first run is already a signed-out device.** A new install's hub runs with no identity until the welcome has
  a name (0386: *no identity made first*). Signed out, the device can be that again, plus whatever it keeps of each
  person who signed out.

## The options

### A · People on the device, chosen from a list

Signing out stops syncing and shows *Who is using Kuraa?*, with everyone who used the device. Choosing a name signs
them in. Nothing is sealed.

- Cheap, and kind to a family. It keeps people from working in each other's name by mistake.
- It protects nothing: anyone at the device can choose your name, and anyone at the login can copy your keys.

### B · Your keys sealed here, opened by a passphrase

Signing out seals your identity, signing key and credentials with a key made from a passphrase you choose. They are
sealed with AES-GCM, as `sealing.ts` seals now. The key comes from a slow, memory-hard function: scrypt, which Node
has, or Argon2id, which Kuraa does not carry yet. Which of the two the phone's host (Bare, 0321) can run is to be
checked. *Who is using Kuraa?* lists the people sealed here.
Choosing one asks their passphrase. A forgotten passphrase is no loss: sign in from another device or with the
recovery key, and the sealed copy is replaced.

- Keeps others out of Kuraa as you, at the same login too, and makes switching quick.
- One more secret to remember. A short PIN would not protect enough against someone who can copy the sealed file
  and try every PIN, as anyone at the login can.
- The system's own checks (Touch ID, Face ID, Windows Hello, the device's passcode) do not tell people apart at one
  login or on one phone: whoever unlocks the device passes. They could guard a device used by one person, but that
  is a different feature (a lock).
- A passkey could seal in place of a passphrase, as a browser seat's present key is sealed (0174: PRF). In the app's
  webview that needs the app tied to a domain of Kuraa's (Associated Domains on Apple's systems), which is untried.

### C · Nothing of yours kept but your work

Signing out removes your identity, recovery key, signing key and credentials from the device, and revokes the
signing key, since no one will use it again. Your settings' store and your workspaces' copies may stay. Signing in
again is the first run's *I use Kuraa on another device* (0386) or the recovery key. It finds your copies here and
uses them again, with a new signing key, so nothing is downloaded twice.

- Uses only what exists. Nothing secret is left on the device, so nothing needs to be sealed.
- Signing back in needs another device online or the recovery key. That is fine for an occasional switch and tiresome
  for a family switching every day.
- Signing out must refuse, or warn plainly, where the recovery key is not saved elsewhere and no other device or seat
  holds the identity: signing out would end it.

### Workspaces' copies, whichever is chosen

When you sign out you choose whether to **keep your workspaces on this device**. They are kept by default, not
synced while you are signed out, and they come back when you sign in. You can also choose to **remove them**.

- **Kept, on a computer:** they stay where they are. The dialog says plainly that others at this login can open the
  folders.
- **Kept, on an iPhone:** they move out of Documents into the app's own folder (a rename within the app's container),
  so the Files app no longer shows them. Signing in moves them back.
- **Removed:** first each workspace's work must reach another of your devices or a server. Sign-out waits for that,
  or names the workspaces whose newest changes are only here and asks.
- **Others see the device offline** for your workspaces, as with *Remove this device from this workspace*. Your
  settings' store (0376) still lists the device as holding copies it kept, and drops the copies it removed.

## The shape it takes

- **Each person on a device a folder of their own**, as each seat has on a server. The first person's stays where one
  person always was (`~/.kuraa` on a computer, the app's own folder on a phone), so that the command line and `pnpm
  dev` find them as before and nothing is moved. Each person added since has `people/<folder>/` beside it, by a name of
  its own (16 hex digits), never their identity's id, which signing in from another device replaces (0386).
  `people.json` there lists them and says who is signed in. None yet: the first person alone, as on every device
  before. A folder holds the person's identity, recovery and signing keys, `revoked.json`, their settings' store
  (`you/`), their credentials and pairings: everything kept beside `personFile()`. The device's own things stay where
  they are: `dht-nodes.json`, `relay.json`, the hub's address and access code (0244), the app's components and logs.
- **Each person's own data in the app's data folder** likewise: their preferences (the workspaces folder, what runs,
  the device's name as they gave it, 0332) and their list of workspaces, the first person's where they always were,
  each other's in `people/<folder>/` there. Preferences are a person's and not the device's, as each person sets up
  Kuraa on the device as on a device of their own, and one person's choices (a folder, R images, servers) are not
  another's.
- **One person signed in at a time.** The app's host runs one hub, for the person signed in, with `KURAA_PERSON` set
  to their identity's file before it starts. Switching closes it as quitting does (every edit written and committed,
  0131) and starts theirs on the same address and access code, so that the page need only load again. Signed out,
  the hub is a folder's with no identity in it, as on a first run, which the welcome fills. Choosing someone kept
  there lets that empty folder go. Several people signed in at once, each syncing in the background, is left for
  later: it would need keys usable while their person is away.
- **Everything of the person's goes with them:**
  - credentials in the key store, named after the person's folder (`people/<folder>/references/zotero`, service
    `Kuraa`), so that two people's do not collide; the first person's named as before;
  - the page's storage, kept by the person's folder as a seat's is by the seat (0173's `scope`). The hub puts
    `<meta name="kuraa-person">` in the page for anyone but the first person, whose page keeps its storage as before;
  - the system's search (CoreSpotlight): one record for the device, saying whose documents the system holds. A hub
    finding another person's clears the system's index before giving its own, so no one finds another's documents
    from the system's search;
  - the person's devices (reMarkable and others, 0385) let go of as their hub stops;
  - pending notifications, removed on signing out. This needs a `clear` in the platform's `notify` (the app's side on
    each system), and so comes with step 2, when someone can sign out;
  - push wake (0400) and background rounds (0327): a round syncs the signed-in person's hub alone. The wake relay
    holds the phone's one push token for everyone's workspaces, so a push for someone signed out wakes the phone for
    nothing. Telling their devices to stop is step 2's, with signing out;
  - `kuraa:` links and Shortcuts open in the signed-in person's workspaces, where one not on their list is said not to
    be here, as now.
- **New workspaces by person.** The first person's go where they always did. Each other's go in a folder by their
  name: `~/Kuraa Workspaces (<name>)` beside the first person's on a computer, `Documents/<name>/` on a phone (named
  by their folder until their identity is made: the welcome, step 2, sets it).
- **Not on servers, the command line or tests.** A server's seats sign out already. A host given `KURAA_PERSON` (the
  command line, `pnpm dev`, tests, `pnpm try`) is one person, and the hub has no people routes there.
- **Where it is, and what it asks:** see *Decided*, below.

## Recommended, before the decision

C first, then B on top: a sign-out that leaves nothing secret behind, and a passphrase for quick switching.

## Decided

**The owner (2026-12-05):** *"The server seat needs to be more secure, but desktop is controlled by the user. Use
option A, but when signing out give someone the option to delete their keys (with appropriate warnings that they'll
need to sign back in from another device)."*

So: **A, with C as a choice in the sign-out dialog.** A device is its person's to control, and whoever shares one
shares it by choice. A server is someone else's machine, reached from any browser, so its seats keep what they have
(passkeys, sessions, the shared-computer timeout, 0170, 0173, 0174). B is not built, and nothing is sealed.

The other questions, answered from the same reasoning (the owner may correct any):

- **Workspaces are kept by default** when you sign out, on a computer as on a phone. The dialog says that others at
  the device can open the folders on a computer. On an iPhone they still move out of what the Files app shows, which
  costs one rename.
- **One person signed in at a time.** Several at once is left for later.
- **Anyone at the device may add a person**, as anyone may set up a new install now.

### Signing out

Settings › You › **Sign out…**, and the same under your name in the menu. The dialog:

- says that Kuraa stops syncing your workspaces on this device until you sign in again, and that anyone using this
  device can sign back in as you from *Who is using Kuraa?*;
- has **Remove my workspaces from this device**, off by default. When it is ticked, each workspace's newest work must
  first reach another of your devices or a server. Sign-out waits for that, or names the workspaces whose changes
  are only here and asks;
- has **Delete my keys from this device**, off by default (C). Ticking it shows its warning in place:
  *Your identity and its keys are deleted from this device, and this device's key is revoked. To sign in here again
  you will need Kuraa on another device (Settings › You › Sign in from another device), or your recovery key.* Where
  no other device or seat of yours is known to hold your identity and the recovery key is not marked saved
  (`recoverySaved`), the warning says instead: *This is the only device with your identity, and your recovery key is
  not saved anywhere else. If you delete your keys, no one can sign in as you again, here or anywhere.* It offers
  **Show my recovery key** first. Signing out without saving it asks once more and names what will be lost. It is a
  warning and never a refusal, because the device is its person's to control.
- deletes your credentials (a library's key, a device's pairing) with your keys. Credentials shared from your other
  devices (0206) come back when you sign in. A credential kept on this device alone is lost, and the warning names
  such credentials.

### Signing in

*Who is using Kuraa?* lists each person kept on the device by name and colour, then *I use Kuraa on another device*
and *I am new to Kuraa* (0386).

- **Choosing a name whose keys are here** signs them in at once, with no question asked (A).
- **Choosing a name whose keys were deleted** goes to 0386's *Sign in from your other device*, with the words box and
  a link to sign in with the recovery key. Once signed in, the workspaces kept here are used again, with a new signing
  key for this device, and none is downloaded again.
- **Forget this person**, beside a name whose keys were deleted, takes the name off the list and deletes their
  folder, along with any workspaces still kept for them (after the same check that their work is elsewhere).

### Steps

1. **The device made for several people:** folders by person, the one-hub switch, and everything of the person's
   kept by person (credentials' names, the page's storage scope, Spotlight entries, their devices). On its own it
   changes nothing a person sees. *Built* (below).
2. **Signing out and in (A):** the dialog with *Remove my workspaces*, *Who is using Kuraa?* (the welcome naming its
   new person's workspaces folder), workspaces moved out of Documents on an iPhone while their person is signed out,
   notifications cleared (`notify.clear`), and the signed-out person's devices told to stop waking the phone.
3. **Delete my keys (C):** the warnings, the recovery key check, the signing key revoked, and signing in again by 0386
   with the copies kept here used again.

## Built: step 1

- **`DevicePeople`** (`packages/host/src/devicePeople.ts`): `people.json` read and written, the first person always
  among the people (`FIRST`, `''`), each other's folder `people/<16 hex>/`; `signOut()` signs in as a folder with no
  identity in it (one kept empty, else a new one), `signIn(folder)` lets go of the empty one left, and the app's data
  folder for it; `list()` reads each one's name and identity's id.
- **`DeviceHub`** (`deviceHub.ts`): the app's one hub, started for whoever is signed in (`KURAA_PERSON` set first),
  switched by closing it and starting theirs; one switch at a time. Without people (`KURAA_PERSON` given), the one
  person's hub as before.
- **The hub** (`HubOptions.people`, `systemSearch`): `GET /hub/api/people` (who is kept, who is signed in) and `POST
  /hub/api/people/switch` (`{ folder }`, or `null` to sign out), the owner's routes, answered 202 before the hub
  closes; the person's credentials named by their folder in the key store (`keyStorePrefix`); the page given
  `<meta name="kuraa-person">` (`serveStaticFrom`'s `head`, index.html never kept by the browser); the system search's
  record by owner (`SystemSearch`'s `owner`: another's cleared first); the person's devices let go of as it closes.
- **The page** (`apps/web/src/scope.ts`, `personHere`): its storage kept by the person's folder where the tag says one.
- **The desktop app** (`apps/tauri/src/host.ts`): `~/.kuraa/people.json` and the app's data folder; each person's
  preferences, list and workspaces folder; the computer's one system search record.
- **The phone** (`packages/host-bare/src/phone.ts`): `people.json` in the app's folder; each person's settings, list,
  and `Documents/<name>/`; one access code for the run, so that a switch only loads the page again; every person's
  list followed where the app's folders moved (`followMoved`).
- **Tests**: `devicePeople.test.ts` (the people kept, signing out and in, a record not sound, real hubs switched on
  one address with the page saying whose), `systemSearch.test.ts` (another person's documents cleared), and
  `keyStore.test.ts` (names by folder).
- **Untried by hand**: nothing in the app reaches the switch yet (step 2's *Who is using Kuraa?* and *Sign out…* do).

## Built: step 2

- **Sign out…** (`SignOutDialog.vue`, in Settings › You where the hub keeps people): what stays and who can open it
  (a computer: the folders; a phone: kept out of the Files app), and **Remove my workspaces from this device**, off by
  default. Ticked, the hub first asks which workspaces have work no other device holds (`POST
  /hub/api/people/switch` with `remove`: 409 `{ onlyHere }`); the dialog names them and offers *Keep them and sign
  out* or *Remove them anyway* (`force`). It is asked, never refused.
- **Work held only here** (`peers/onlyHere.ts`, `Peers.onlyHere()`): each branch, and each space's, against what every
  other device last said it holds (`refs/remotes/<device>/…`, `refs/kuraa/peer-spaces/<device>/…`); a workspace that
  has never synced is only here. "Elsewhere" is as far as this device knows. A server or device that took the work
  since its last word is not counted.
- **Leaving** (`Hub.leave`): the push wake withdrawn first (`sayWake(null)` to every workspace's devices, at most 3 s,
  so that a signed-out person's phone is no longer woken for them), the notifications cleared (`notify.clear`,
  platform contract 1.13: macOS's and iOS's delivered and pending, nothing where the shell is older), the system
  search's entries cleared last (`SystemSearch.clearAll`, nothing kept after it), and the workspaces removed when
  asked (the list and their folders).
- **Who is using Kuraa?** (`SettingsDialog.vue`): the welcome lists the others kept on the device by name, each signed
  in by choosing them (`people.ts`: the switch asked for, the hub watched until it is theirs, the page loaded again).
  The page of an added person, or of no one, takes no name from the computer's git identity or a link
  (`apps/web/src/main.ts`): the welcome asks. A page that kept no name at its address (the desktop app's hub takes a
  new port each run, and a browser keeps a page's storage by its address) takes it from the hub before asking: the
  person's settings it keeps (0205), else their identity's name (`App.vue`'s `whoFromHub`). Without it, choosing
  someone in *Who is using Kuraa?* only brought the welcome back, listing whoever had just been left. A new person's workspaces folder is named after them
  (`~/Kuraa Workspaces (<name>)` on a computer, `Documents/<name>/` on a phone) once they have one.
- **The iPhone** (`host-bare/src/away.ts`, `phone.ts`'s `inSight`): on each switch, the workspaces of everyone not
  signed in move from Documents to the app's own `away/<folder>/`, out of the Files app, and the signed-in person's
  come back (beside any folder that took their place meanwhile), their lists following.
- **Tests**: `devicePeople.test.ts` (leaving: devices, notifications and search cleared; workspaces removed only once
  asked again), `onlyHere.test.ts`, `away.test.ts`, `systemSearch.test.ts` (`clearAll`), and the browser spec
  `sign-out.spec.ts` (sign out from Settings, the welcome with no name, back in by choosing yourself).
- **Not built**: *Sign out…* under your name in the menu (Settings › You only), and colours beside the names in *Who is
  using Kuraa?*. **Untried by hand**: the desktop app and the iPhone (notifications cleared, workspaces moved out of
  Files).

## Built: step 3

- **Delete my keys from this device** in *Sign out…*, off by default (`SignOutDialog.vue`). Ticked, its warning shows
  in place, from `GET /hub/api/people/keys` (`Hub.keysHere`): always what goes and how to sign in again; then the
  graver of: *This is the only device with your identity…* (the recovery key here only and no other device or seat
  known to hold the identity's keys: `knownKeys` less this device's and those revoked), *Your recovery key is on this
  device only…*, or *No other device of yours is known…*; and the credentials kept here alone (not taken from your
  settings' store), by name and account. **Show my recovery key** and **I have saved it** are there
  (`/hub/api/people/recovery`, `…/recovery/saved`: the hub's own, so that they work with no workspace open). Where
  nothing would be left to sign in with, signing out asks once more, saying so. It is never refused.
- **Leaving with them** (`Hub.leave`'s `deleteKeys`, `letKeysGo`): this device's signing key revoked by the identity
  (`ownRevocation`: `revokeKey` refuses the key in use), kept in `revoked.json` and said at once in every workspace and
  your settings' store (`personChanged`); every credential in the person's folder forgotten, the key store's by the
  person's name (`credentialsIn`, `forgetCredentials`: whichever component keeps it, found by its file). Once the hub
  has closed, `DeviceHub` deletes the key files (`deleteKeys`: identity, recovery key, signing key, revocations, the
  seal key of what you share, any kept aside) and keeps the person by name (`DevicePeople.keysDeleted`: `away`, with
  their identity's id and the revocation). Their settings' store and workspaces stay, unless removed as in step 2.
- **The revocation reaches** the devices each workspace reaches as it next syncs: at once where they are connected,
  else when the copy kept here syncs again, which is when its person is back. It is kept with their name too, and put
  in their `revoked.json` as they sign in again (`DevicePeople.arrived`), so every workspace says it then. A workspace
  removed as they left takes it with it unless it reached another device first. The key itself is gone from the
  device, so the revocation matters only against a copy taken before.
- **Who is using Kuraa?** lists them as *Ada (signs in again)*. Chosen, their folder is signed in with no keys, and the
  page shows **Sign in as Ada** (`AwaySignIn.vue`) before anything else: the three words their other device shows, their
  identity's line or their recovery key, in one box (`POST /hub/api/people/sign-in`, `Hub.signInAgain`). Only their
  identity is taken (another's keys are refused, naming whose they are). By the recovery key, the identity is recovered
  keeping every other key the workspaces know as theirs, less this device's old one. Then a new signing key for this
  device, the workspaces kept here used again, and the page loads as theirs. *Not Ada?* signs out again.
- **Forget** beside their name (`POST /hub/api/people/forget`, `DeviceHub.forget`): their name, folder and data, with
  the workspaces kept for them (each app's list, `registryOf`), asked again, naming them, where a workspace has work no
  other device is known to hold (`onlyHereAt`, for a workspace not open). The first person's folder is the device's
  too: what is theirs in it goes (their settings' store), and their preferences in the app's data stay for whoever
  signs in there next.
- **Tests**: `devicePeople.test.ts` (kept by name, only their identity back, the revocation kept; deleting keys and
  signing in again by the recovery key on real hubs; forgetting, asked again), `keyStore.test.ts` (credentials found
  and forgotten, the store's too), and `sign-out.spec.ts` (the warnings and the second ask, then *Sign in as Ada*,
  another's line refused, hers taken).
- **Untried by hand**: the desktop app and the iPhone (the system's key store emptied of the person's credentials).
- **Found on the way, not changed here**: on a hub with no workspace open, the page reaches no identity routes
  (`/api/person` answers that this is a hub), so 0386's *I use Kuraa on another device* is not offered in the welcome
  of a device with no workspaces. *Sign in as Ada* uses the hub's own route, so it does not depend on that.

---
status: done
area: apps
---
# 0391 · The platform for the host: notifications, Shortcuts, search, a key store

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0651](0651-sync-noticed-again-once-back-online.md), [0666](0666-the-light-says-how-it-syncs.md), [1015](1015-the-iphones-reports-of-23-december.md), [1113](1113-notifications-kept-by-the-core-said-by-a-component.md) and [1123](1123-the-systems-notification-settings-opened.md).
<!-- /made -->

> *The rest of [0369](0369-what-the-platform-offers.md)'s list, "later, the host side": the system's search,
> Shortcuts, notifications, the Files app, a key store for credentials.*

**Status: decided by the owner (2026-12-04, *Decided*, at the end): as recommended; built in its steps.**

## What is asked

0369 built one catalog of what the platform offers, reached from the page, set up so the device's own host could be
given it later. [0389](0389-saving-battery-and-data.md) gave the host its first service (the device's facts, told by
each app over its channel to its own host). 0369 named five more for the host side, for things that must work with no
page open or that the host itself holds:

- **The system's search**: Spotlight finding a document by its words, opening it in Kuraa.
- **Shortcuts**: the system's automation (Shortcuts on an iPhone and a Mac, Siri) doing a few things in Kuraa.
- **Notifications**: the system telling the person something while Kuraa is not in front.
- **The Files app**: other apps reaching workspaces through Kuraa.
- **A key store**: credentials (a library's key, a device's pairing, a voice's key, a site's token) kept by the
  system's store rather than in files.

This record says what each is worth, where it lives, and in what order, before any is built.

## What there is today

- **Search**: the core keeps a workspace index (0196: each document's title, id, fields, headings, links), which
  Quick Open and the components read. On a Mac and on Windows, workspaces are folders of plain files in the home
  folder, which the system's own search already indexes by their words (not by Kuraa's titles, and opening one opens
  the file's default app, not Kuraa). On an iPhone, workspaces are in the app's Documents, which the Files app shows,
  but Spotlight indexes no app's files: nothing of a workspace is found by searching the phone.
- **Shortcuts**: nothing. Neither app registers a link scheme (`kuraa:`); invitations are text pasted in.
- **Notifications**: none from the system. The page says things while it is open (banners, the warning triangle of
  0377, toasts). The iPhone app's background rounds (0327) sync quietly. 0201 left notifications "for when
  components come from elsewhere".
- **The Files app**: already there on an iPhone (0291: workspaces in Documents, which the Files app shows and other
  apps open from). On a computer, workspaces are ordinary folders.
- **Credentials**: files beside the person's key, readable only by their owner (`credentials.ts`, `writePrivate`),
  never in a workspace, shared among the person's computers when they say so, sealed (0206). On an iPhone they are in
  the app's own folder, protected by the system's data protection.

## What decides it

- **No phone special cases** (the owner, 2026-12-03): each is for every device that can have it, or none; where one
  platform alone can, it is that platform's part of a service every app may report (0369's `needs`, never faked).
- **The host's side, through the app's channel** (0389): the app tells its host, and the host asks its app, over the
  channel it already has (the desktop shell's stdin and stdout, the iPhone's Bare IPC). A server has no app: these
  are absent there, and what uses them goes without.
- **Merit over compatibility**, and **established libraries** where a library is needed.
- **Apple's rules**: App Intents (Shortcuts) are read from the app as it is built, in Swift: a fixed few, in the app,
  not added by components at run time. CoreSpotlight takes items from the app at run time. Local notifications need
  no server (unlike a push, thread 2 of the mobile work, which needs Apple's key and is not this).

## Each, weighed

### Notifications (recommended first)

What people would want to hear of while Kuraa is not in front, each a kind the person can turn off:

- **A comment or reply on a document of theirs**, or replying to theirs (the comments feature knows whose is whose).
- **A render or a run they asked for, done or failed**, when it took long enough to leave (a book to PDF, a long
  chunk; sent to another device, 0368).
- **Sync trouble that lasts** (0377's triangle, say an hour on): the one thing that silently costs work.
- **An update ready** (the desktop app), where today only the updates window says it.

How: a platform service `notify` (`show({ title, body, open })`, `permission()`), in the catalog as any other, both
sides. On a Mac and on Windows, the desktop app through Tauri's notification plugin (the system's own centre); on an
iPhone, `UNUserNotificationCenter` local notifications, the permission asked the first time one would be shown, from
the host while the app is in the background too (its round sees a comment come in); in a browser, the web's
`Notification`, only while the page is open. Clicking one opens what it is about. A component, **System
notifications**, on by default, says which kinds; features say what happened through the core (a moment, as 0369's
`ctx.moment`, but for the person rather than the hand).

### Shortcuts (recommended second)

A fixed few actions, named by Kuraa, offered to the system's automation:

- **Open a document** (by workspace and path, or by searching titles), **New document** (in a workspace, with a
  title), **Add to a document** (text appended, as a capture: the most asked of note apps), **Run a command** (by its
  id, 0091; the commands features give as its choices).

How: on an iPhone, App Intents in the app's Swift, each asking the host over its channel (its answer the intent's
result); on a Mac, the same intents would need Swift in the Tauri app (a Swift package linked into its Rust build:
possible, not tried). Simpler for every computer: a **`kuraa:` link scheme** the desktop app registers
(`kuraa://open?workspace=…&path=…`, `kuraa://new?…`, `kuraa://add?…`, `kuraa://command?id=…`), which Shortcuts,
Alfred, Raycast, scripts and other apps can open, and which invitations could use too. Recommended: the link scheme
on every app first (the iPhone registers it as well), App Intents on the iPhone after, then on a Mac if the Swift
package can be built.

### The system's search (recommended third)

Documents found by Spotlight and opened in Kuraa: each document's title, headings and words given to the system's
index from the workspace index (0196), kept in step as it changes, taken out as a document goes or a workspace is
removed. On an iPhone this is the only way to find a workspace's words from the phone's search: CoreSpotlight from
the app, which the host tells over its channel. On a Mac, CoreSpotlight from the desktop app too (Spotlight then
shows the document by its title, and opens it in Kuraa rather than in a text editor); Windows' own search already
finds the files. A service `searchIndex` (`put(items)`, `remove(ids)`), host side only, absent on a server. Its cost:
the index made once for every workspace (thousands of documents), then kept in step: with 0389's budget, put off
while saving battery.

### A key store (recommended fourth)

Credentials in the system's store (the Keychain on a Mac and an iPhone, Credential Manager on Windows, the Secret
Service on Linux) rather than files. What it buys: on a computer, another program the person runs cannot read them as
it can a file in their home folder; on an iPhone, little (the app's folder is its own already). What it costs: the
host is Node or Bare, so either it asks its app over the channel (the host side of 0369, no native code in the host)
or it carries a library (`@napi-rs/keyring`, maintained, prebuilt for every desktop platform; nothing for Bare). A
server has no store and keeps files, as now; sharing among the person's computers (0206) is unchanged, as it moves
sealed copies. Recommended: through the app's channel, files where there is no app, moved over once as the host
starts.

### The Files app (recommended: nothing)

On an iPhone workspaces are already in the Files app; on a computer they are folders. A File Provider (the system
fetching a workspace's files through Kuraa as they are opened) is worth it only with files that are not on the
device, which is the question of large files fetched when opened (the fifth thread of the mobile work, its record
proposed and held by the owner, not merged). Left to it.

## Recommendation

Build the host side of the catalog as 0389 began it (the host asks its app over the channel, the app answers or
tells), and these on it, in this order, each merged on its own:

1. **Notifications**: the `notify` service on the desktop app, the iPhone and the browser; the System notifications
   component, on by default, with the four kinds above, each the person's to turn off; clicking one opens its
   document.
2. **Shortcuts**: the `kuraa:` link scheme on both apps (open, new, add, command); then App Intents on the iPhone.
3. **Search**: CoreSpotlight on the iPhone and the Mac, fed from the workspace index, paced by the budget.
4. **The key store**: credentials in the system's store through the app, files on servers.

The Files app: nothing now (the large-files record's, held).

## Questions for the owner

1. **Which, and in this order?** Notifications, Shortcuts, search, the key store; the Files app left to the large-files record. *Settled by [0391](0391-the-platform-for-the-host.md).*
2. **Notifications**: the four kinds (comments and replies on yours, a long render or run done, sync trouble that
   lasts, an update ready), from a System notifications component on by default, each kind the person's to turn off? *Settled by [0391](0391-the-platform-for-the-host.md).*
3. **Shortcuts**: a `kuraa:` link scheme on every app first (open, new, add text, run a command), App Intents on the
   iPhone after? *Settled by [0391](0391-the-platform-for-the-host.md).*
4. **The key store**: worth doing (another program on a computer cannot read credentials), through the app's
   channel, with servers keeping files? *Settled by [0391](0391-the-platform-for-the-host.md).*

## Decided

The owner (2026-12-04), to the four questions: *"1. yes 2. yes 3. yes 4. yes"*.

1. **Which, and in what order**: notifications, Shortcuts, search, the key store, each merged on its own; the Files
   app left to the large-files record.
2. **Notifications**: the four kinds (comments and replies on yours, a long render or run done, sync trouble that
   lasts, an update ready), from a System notifications component on by default, each kind the person's to turn off.
3. **Shortcuts**: a `kuraa:` link scheme on every app first (open, new, add text, run a command), App Intents on the
   iPhone after.
4. **The key store**: credentials in the system's store through the app's channel; servers keep files.

## Built

### Step 1: notifications

- **The platform's `notify`** (platform contract 1.8, page and host; main took 1.7 for 0394): `show({ title, body?, tag?, open? })`, whether
  it was shown; `allow()`, asking the person while Kuraa is in front; `onOpen`, told what a click opens (`{ workspace,
  path? }`). Shown only while Kuraa is not in front, everywhere.
  - *A Mac*: the desktop app, through the Notification Centre (`notifications.rs`, objc2-user-notifications), offered
    only as the app is bundled (the centre stops a program with no bundle). What a click opens goes with the
    notification (its userInfo), so a click after the app has quit starts it and still opens it. From the app's own
    pages only (`notify_show`, `notify_allow`): a joined host's would speak for another's workspaces.
  - *An iPhone*: `UNUserNotificationCenter` (Platform.swift's `SystemNotifications`), its delegate set as the app
    starts, a click that starts the app kept for the page to come.
  - *A browser*: the web's `Notification`, while the page is open and not focused.
  - *Windows and Linux*: none from the app yet; the page's web view's own where it has one.
  - `allow()` was not in the recommendation: an iPhone asks only while the app is in front, and `show` is for while it
    is not, so without it the person would never be asked. The component asks once as it starts, and its panel has
    *Allow notifications…* (a browser asks only from a click).
- **The host's side of the catalog**, as 0389 began it: the app says what it offers as it starts its host
  (`KURAA_PLATFORM`), the host calls (`{ call, service, method, args }`, a line on the desktop shell's stdout or the
  iPhone's IPC) and the app answers (`{ answer, ok }` or `{ answer, error }`) (`appPlatform.ts`; the hub's `platform`).
  Only the services the contract gives the host's side; none on a server.
- **Notices** (feature contract 4.14): `ctx.notice({ kind, title, body?, path?, tag? })`, the kinds `comments`,
  `done`, `sync`, `update`. The hub's `Notices` drops one where the System notifications component is off for the
  workspace, hidden by you, or its kind turned off in your settings (`features.notifications`); shows it through the
  app's `notify` where the host has one; else tells the workspace's open pages, whose client half of the component
  shows it through the page's own. Not on a server: whose a notice is there is its people's, each told on their own
  devices (a server's seats are left for later). *Since [0628](0628-notifications-no-longer-named-by-the-core.md), the
  hub only tells its events (`kuraa.notices`); System notifications' host half decides all of this, the core naming it
  nowhere.*
- **System notifications** (`@kuraa/notifications`, on by default): a switch for each kind in Settings › You.
- **The four kinds**:
  - *Comments*: the comments feature, on what comes in from another device (`merge`; not a workspace's first sync):
    someone else's reply to a comment in your own file, or their comment on a document of yours, which is one you have
    worked on on this device (its saves remembered) or have comments on yourself. One notice for a document's new ones.
  - *Done*: a render or a run of this device's that took 30 seconds or more, done or failed.
  - *Sync*: what the page's light warns of (0377), seen by the hub on its own clock (ten minutes; half an hour while
    saving battery; not offline): an online copy that fails, a server behind, no server reached while the network is
    there, this device removed. Told once it has lasted an hour, once for each time it starts. Being offline is not.
  - *Update*: the desktop app's update downloaded, once for each version, said by the shell to its host.
- **A click** shows the app and tells its page, which switches to the workspace where another is open and, once it
  has opened, opens the document.

Untried on the devices: Notification Centre, the iPhone's notifications and their clicks have been type-checked and
built, not shown.

### Step 2: Shortcuts

- **The `kuraa:` link scheme**, on both apps (the platform's `links`, platform contract 1.9, the page's side, the app's
  own pages only):
  - `kuraa://open?workspace=…&path=…`: a workspace (by its id, else its name in any case; none named, the one open),
    and a document in it.
  - `kuraa://new?workspace=…&folder=…&title=…&text=…`: a new Markdown document named by its title (a number added where
    the name is taken), with the text, opened.
  - `kuraa://add?workspace=…&path=…&text=…`: text added at a document's end, a paragraph of its own, committed as the
    person's (`POST /api/files/append`, through its room where it is open); the document made where it is not there.
  - `kuraa://command?workspace=…&path=…&id=…`: a component's command, by `feature:id`, its id or its label, the
    document opened first.
  - *Where*: the desktop app registers it through Tauri's deep-link plugin (on a Mac in the bundle's Info.plist; on
    Windows and Linux by the installer, so a portable AppImage has none), a link that starts the app again reaching the
    one running through the single-instance plugin; the iPhone in its Info.plist (`onOpenURL`). Each app keeps a link
    until its page takes it, and tells the page there are some: one that started the app waits for the page. A browser
    has none (a page may register only `web+` schemes).
  - *Asked first*: any web page may open a link, so what changes something (`new`, `add`, `command`) is asked about,
    naming what and where, until the person ticks *Don't ask again on this device*, which Settings › This computer
    shows and undoes (kept in this browser, the person's own). Opening is never asked about.
- **App Intents on the iPhone** (`Intents.swift`): *Open in Kuraa*, *New Kuraa Document*, *Add to Kuraa Document*, *Run a
  Kuraa Command*, each making its `kuraa:` link and giving it to the app as another app's would be (one way in, one set
  of rules), each opening the app; three offered to Siri and Spotlight without a shortcut made first. On a Mac, the
  link scheme stands in for them (Shortcuts opens URLs); App Intents there would need Swift in the Tauri app, not tried.

Untried on the devices: the scheme's registration, a link that starts the app, and the intents in Shortcuts have been
type-checked and built, not used.

### Step 3: the system's search

- **The platform's `searchIndex`** (platform contract 1.10, the host's side only): `put(items)`, each a document by its
  workspace and path, with a title, a line under it and its words; `remove(workspace, paths)`; `forget(workspace)`;
  `clear()`. A page is never given it: of the app's report, the page takes only its own side's services (`reportFor`).
- **Fed by the hub** (`systemSearch.ts`; a component since [0629](0629-the-persons-workspaces-a-service.md), system-search, its record in the part's keeping), where the app offers it and never on a server: a minute after starting, then
  every five minutes, hourly while saving battery. Each workspace open is read from its index (0196): a document is read
  again only where the index's stamp for it changed, and given again only where what is given changed (a hash of it).
  What is given: its title (else its file's name), *workspace · how it starts* under it, and its first 100,000
  characters of words, as its type reads them. A document gone is taken out; a workspace renamed has every document
  given again (its line names it); one off the list is taken out whole, at once when it is removed, else at the next
  round. What was given is kept beside the list of workspaces (`.kuraa-system-search.json`); where that is missing or
  of another form, all of Kuraa's in the system's index is cleared and given again, so nothing given is left unknown.
- **The apps**: CoreSpotlight on the iPhone and on a Mac (from the app as it is bundled), each document known by its
  `kuraa://open?workspace=…&path=…` link and kept with its workspace (its domain). A result chosen opens Kuraa with that
  link, followed as another app's would be (step 2): on the iPhone by `onContinueUserActivity`; on a Mac, where tao's
  app delegate passes over every activity but the web's, by its two methods for one replaced as the app starts, any
  other activity passed on to tao's own. Windows and Linux: none (Windows' search finds the files themselves).
- **Whether to be found**: the system's own setting (Siri & Search › Kuraa on the iPhone, Spotlight's on a Mac), not a
  setting of Kuraa's.
- A link's words are percent-encoded whole, `+` too, which a page reads as a space: the iPhone's intents made links
  with `URLComponents`' query items, which leave it, and now share the search's encoding (`kuraaLink`).

Untried on the devices: the index and a result opening Kuraa have been type-checked and built, not used.

### Step 4: the key store

- **The platform's `keyStore`** (platform contract 1.11, the host's side only): `get(name)`, the secret or null;
  `set(name, secret)`; `remove(name)`. The desktop app's through the keyring crate (the Keychain on a Mac, from the
  app as it is bundled, since a program built afresh is another app to the Keychain each time; Credential Manager on
  Windows; the Secret Service on Linux), under the service `Kuraa`; the iPhone's the Keychain, readable after the
  phone is first unlocked (its background rounds sync while it is locked) and on this phone only (neither in its
  backups nor in iCloud's Keychain).
- **What is kept there**: the person's credentials (`credentials.ts`: a library's key, a device's pairing, a voice's
  key, a site's token), each by its file's path from the person's folder (`references/zotero`). Its file stays, with
  the rest of what is kept for it (whose account, what the kind keeps beside it) and `inKeyStore: true`, so that the
  list of what is kept, each component's folder beside it, and sharing among the person's computers (0206) are as they
  were. Not the device's own keys (its identity's, the key it seals with): they are what the host is before anything
  else, read before the app may answer.
- **Moved over** as each is first read, and each workspace's read once as it opens, where the app offers the store.
  Where the store will not take one (no Secret Service running), its file keeps it as before; where it cannot give one
  now (a phone not yet unlocked), it is asked again next time rather than taken as none.
- **Where there is no app** (a server, the command line's own host on a computer): files, as before. A credential in
  the store is not read there: given again there, it is kept in its file, and moved into the store when the app next
  reads it.
- **Untried on the devices**: the Keychain, Credential Manager and the Secret Service have been built and
  type-checked, not used.

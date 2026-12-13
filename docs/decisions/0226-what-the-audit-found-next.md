---
status: done
area: process
changes: [0170, 0223]
---
# 0226 · What the audit of the core found next, and what changed

> Follows [0225](0225-what-an-audit-of-the-core-found.md), whose *Not done* this works through. Changes what a
> server's sign-out ends and what it counts ([0170](0170-signing-in-to-a-server-from-a-browser.md)), how its
> certificates are kept, how a code-only update proves itself
> ([0145](0145-code-only-updates.md): its "a way back" now covers code that fails after `hello`), what read-only
> means in the editor ([0066](0066-permissions-without-a-centre.md)), how rooms meet a branch deleted, a folder gone
> or another spelling ([0037](0037-host-safety.md), [0077](0077-one-leader-per-room.md)), what the gate does where a
> file was moved ([0222](0222-kuraa-makes-its-own-merges.md); the signature and ties part of merge version 8, not yet
> released), how many renders run at once ([0106](0106-a-books-own-settings-and-epub.md)), what a link takes from a
> device ([0071](0071-network-review.md)), and how the hub loads components and reopens workspaces
> ([0196](0196-components-from-elsewhere.md), [0103](0103-workspaces-out-of-cloud-folders.md)). No `PROTOCOL` bump.
> The desktop app's shell changes, so the next release is a whole-app update for everyone, once
> ([0223](0223-the-shell-is-what-it-is-made-from.md)).

**Status: built.** The owner asked to go on with the audit's medium findings. Eight groups, each fixed with a test
that fails without it, then put together and tested whole.

## The server and signing in

- **Signing out closes the session's WebSockets.** A session was checked once, as a room's socket opened, so
  signing out (everywhere else too) left anyone with the cookie and a document open still editing. Each socket is
  kept with its session, and whenever a seat's sessions end (signing out, a passkey removed, a recovery, the seat
  removed) the sockets of sessions no longer live are closed. A session that simply runs out closes its sockets only
  when something next ends sessions on its seat.
- **A shared computer's sign-in is answered.** About one in five never left *Waiting for your approval*: a seat
  started again a moment before still had its workspace opening when a page asked for a room, the hub passed that
  socket through after its closing began and never finished closing, and the request waiting on it was never
  answered. A hub closes sockets waiting for a workspace and passes none through once closing; a seat started again
  for a new key is not waited on, and a request meanwhile waits for its stop before starting it again.
- **Only what guesses or costs is counted.** Every sign-in request counted toward sixty a minute an address, the
  page checking its own code every second and a half too, and the page gave its code up at the first refusal, so two
  people behind one address pairing at once were both turned away. Polling is not counted, and the page asks again,
  less often, when refused or unreachable.
- **A recovery key is read as written.** A name not in ASCII was read as Latin-1 (*Zoë* became *ZoÃ«*), signed so
  into the seat and its workspaces, and worse at each recovery. It is read as UTF-8.
- **A certificate near its end no longer stops a server starting.** One with under a month left was thrown away at
  start, so a start while Let's Encrypt could not be reached failed whole, peers and all. Any certificate not yet
  ended is taken; one due is renewed in the background, each day until it is, each failure logged with the days
  left. Staging certificates are kept under names of their own, and one found under production's names is not
  served.

## The desktop app

- **Code downloaded is on trial at every start** until it has answered `hello`, run a minute, and started its hub
  if one was asked for in that minute. On trial, the host stopping unasked, or its hello or hub failing to start,
  marks downloaded code bad and starts the app again on its own code, once (before, only a stop before `hello` did,
  and code that crashed as its hub started was chosen again at every start). Where the app's own code fails so, it
  looks for an update at once and waits for it before exiting. `fetch-git.mjs` fetches git again when its stamp
  names another build.

## The page

- **Read-only is one rule.** A transaction guard drops every change made in the page to a document the person may
  not change (a feature setting the header, the click under an empty header, replacing in find), lets through what
  comes from the room, and undo and redo do nothing. A document a feature was given reopens when read-only changes,
  so the feature is told. Such edits never reached the file: the host's relay did not write them; they changed the
  person's own copy.
- **Settings › You keeps your name when the address changes.** The connection form gave back its whole copy from
  when Settings opened, and the name, email and colour in it went back, to every computer of yours. Each form gives
  only its own fields, laid over your settings as they are.
- **Settings › Document keeps what was typed** when the editor reopens beneath it (a feature turned on, a reseed):
  the form stays for its document while the window is open and writes on close through the view there is then.
- **A renamed document keeps its place**, and a new document is named after its title only once no pane shows it
  (before, clicking into the pane beside renamed it and opened it at the top).
- **No workspace opened beneath a dialog**: the desktop menu's Open Folder waits as New Document does, and
  Permissions and Invite close when another workspace is shown. **Your settings in a burst** of changes are no longer
  shown undone: requests are numbered, a stale load is dropped, unanswered changes are laid over a load.

## The host

- **A room on a branch deleted outside the app holds up no sync.** A clean room for another branch commits nothing,
  and a failure in another branch's room no longer stops what runs before every integrate and Sync; a room holding
  edits on a deleted branch keeps them beside where the file was (`draft.from-feature.md`, committed into its space
  where it was opened in one) and sends its people there.
- **A space's file edited outside the app is never written over** by another device's work in the space: it is
  committed into its space first and merged, as `commitInTheWay` does for the workspace's own files.
- **One room for one file, whatever it is asked for as.** Where the file system takes another case or another form
  of the accents for one file, the room is opened under the disk's name.
- **Nothing set going while the host stops**, and **a room whose folder went outside the app** is closed as a file
  renamed or deleted is, its people sent where the file went or what it held kept beside, not retried every minute.

## Merging and the gate

- **A refusal follows the file to its new name.** Where a merge's other side moved a file (merging's own rule) and
  the gate refuses a change to it, the refusal holds at the new name too, whoever made the merge: one from version 7,
  a server, or a program of its own is kept out as a merge made now is. 0225's gap closed.
- **The merge signature names every type a device reads files by** when merging (version, priority, whether it
  merges its own way), and of types of equal priority the lowest id takes a file, not the first registered. Part of
  merge version 8, in no release yet. A merge's message goes to git on its input (0224 did this; a test keeps it).

## Running and rendering

- **A session that cannot start is tried once** for the runs waiting on it, and a run that never reached its session
  replaces no output. **Renders are limited across the host**: where code runs, `--max-sessions` at once; with no
  environment, two; the rest wait, saying so. Renders and sessions are counted apart, so the most containers at once
  is twice `--max-sessions`. **Two requests at once render once**, what each compiles and comments its own.
- **A comment's words reach Word as text**: every Markdown punctuation mark is escaped but the four smart typography
  uses, so no one can put raw Word XML, an image or a link into the owner's export.
- **An interrupt as a run starts is not lost**, and **what never finishes is given up**: run-kit says an engine's run
  settles once its session stops; the runner gives it up fifteen seconds after; a render is given up a while past its
  limit; tool installs stop when the host closes.

## The peers

- **What a link makes a device do is bounded.** Past 64 messages waiting, the connection is read no more until half
  are taken (the sender waits); past 1,024, or 256 MiB unread at the other end, the link is closed; nothing is taken
  from a closed or turned-away link; a device not yet let in says hello eight times at most; asking for records and
  operations is answered eight at once, then once a second, asks meanwhile put together, none dropped. A link held
  past its keepalive (some fifteen seconds) times out.
- **Run outputs from another device are bounded in total** (what its commit may hold, 64 MiB), and an outputs commit
  larger than a device publishes is refused from its sizes before it is read. **A device joining is let in on the
  connection it has**, and welcomed again where its connection was replaced; **a device closed while it starts**
  leaves no listener or local-network membership running.

## The hub

- **One registry of every id loaded**: a package whose ids clash is listed with why and brings nothing, where the
  clash used to open no workspace at all; Add refuses a component removed but still in use. **The hub passes a
  client's going on** to the workspace (a cancelled clone stops at once). **The list is saved in order.** **A workspace
  reopened is waited for**, as at start, not answered 503. **A feature writes only what it may** as the host will write
  it, every core file in `.kuraa/` refused. Owner routes refuse before reading a body; a bad id is a 400; your
  settings' lock is taken by one process only.

## Not done

From the audit's report, still open when this was written: room leadership worked out from each device's own
connections (two leaders under partial connectivity); a session expiring by time not closing its sockets;
`lockFolder` on a server having the stale-lock race `youStore` had; the refactors (one commit builder, `host.ts`,
`node.ts`, `identity.ts` and `App.vue` split, a store for JSON files, one shape and bound for every message); and the
components 0225 lists. Since then the files were split, the components moved (0242, 0245) and the lead of a session
worked out anew (0246); what is still open is listed in [0249](0249-what-the-audit-leaves-open.md). *Done: the lead of a session in 0246; the rest, carried to 0249, done there.*

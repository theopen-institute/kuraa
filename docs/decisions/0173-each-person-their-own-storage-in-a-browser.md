---
status: done
area: servers
---
# 0173 · Each person their own storage in a browser, and shared computers

> Adds to [0170](0170-signing-in-to-a-server-from-a-browser.md) (signing in to a server from a
> browser). `PROTOCOL` is unchanged; nothing a workspace keeps changes.

**Status: built.** Asked whether two people could sign in to one server from one browser, the answer
was: one after another, yes, but what the app kept in the browser was not kept apart. The owner:
*"fix the storage separation in a worktree, and give option to sign in at a public seat (to prevent
caching). User switching isn't necessary yet, but I want to build the architecture in a way that will
make it easy to add later."*

## What was wrong

Signing out ended the session (its cookie) and nothing else. What the app keeps in the browser was the
browser's, not the person's:

- **Settings › You** (name, email, colour) in `localStorage`, sent with every room connection, where the
  host records them for co-author credit: the next person could be credited as the one before.
- **The rooms' cache** in IndexedDB, keyed by server address, branch and path: the same for everyone on
  one server. The documents one person could read stayed on the disk, where the next could read them
  through the browser's developer tools, hidden files too; and edits the host never had, which the
  cache carries from a file's older room into its next (0136), could reach the next person's room as
  theirs.
- Every choice kept for the reader (folds, views, the open document, a day's target): the next
  person's to see.

## Each seat's storage its own

**One module keeps everything the app and its components keep in the browser**:
`@kuraa/feature-kit/storage` (also in `@kuraa/feature-kit/client`), dependency-free so the sign-in page
uses it too:

- `browserStorage()`: `local` (kept across visits), `tab` (kept for the tab), each a `get`, `set` and
  `remove` that never throw, and `database(name)`, the name to give an IndexedDB database, or null where
  nothing may be kept.
- `useBrowserStorage({ scope, shared })`: whose storage the page uses, set once by the shell.
- `forgetBrowserStorage(scope)`: everything kept for a scope, its keys and its databases.

The **scope** is the seat's id, which the server now says in the page (the `kuraa-signed-in` tag: `seat`).
A seat's keys begin `kuraa@<seat>/` (`kuraa@1f3a…/kuraa:settings`), its databases likewise. On this
computer's own host (the desktop app, a host of one's own, `pnpm dev`) the scope is empty and every key is
as it was: nothing to move, nothing lost.

No code in the core or a component touches `localStorage`, `sessionStorage` or `indexedDB` but through
it, so a component made by someone else that keeps choices is kept apart for each person too, by using the
contract. The rooms' cache (`@kuraa/session`, which depends on nothing) is given its storage by the
editor (`RoomOptions.storage`), as before keyed by file, now within the seat's scope.

**Set before anything loads.** A component may read what it kept as its module loads (Composition mode
does). So the web shell's first import (`apps/web/src/scope.ts`) reads the tag and sets the scope, before
the app or any component is evaluated.

**Signing out forgets it.** The app's page cannot delete the databases its rooms hold open, so signing out
notes the scope for the tab (`kuraa:forget`, in session storage), and the sign-in page it goes to forgets it
there, with nothing open. Signing out from the sign-in page's own account view (**Your sign-in…**)
forgets it at once (`/auth/api/me` now says the seat). Being signed out another way (everywhere else, a
blocked seat, a session's end) leaves what was kept until that person signs out there; on a computer of
their own, that is the cache doing its work.

**What 0.15.0 kept, unscoped, on a server's page is deleted** by the sign-in page as it loads
(`forgetUnscoped`: keys beginning `kuraa` but not `kuraa@`, and databases not beginning `kuraa@`, where the
browser lists them). It cannot be told whose it was, and the app never reads it again, so deleting it loses
nothing it could reach (edits never sent in it included: the cache that held them is no longer the one
read), and leaves nothing for the next person. Only a server serves that page, on an origin that is its
seats' alone.

## A shared or public computer

The sign-in page's first screen has **This is a shared or public computer**, which applies to however
they then sign in (a passkey, approved from the app, joining from a link, recovering):

- **Nothing kept in the browser**: `local` is in memory, for the page alone; no rooms' cache at all
  (`database` is null), so a room is only in memory, and edits not yet sent are lost if the page is closed
  (the browser asks first, as ever: 0136). The tab's storage is used, as it ends with the tab, and is
  forgotten on signing out.
- **A shorter session**: its cookie has no `Max-Age`, so the browser lets it go as it closes; on the server
  it lasts 30 minutes unused and 12 hours at most (`SHARED_SESSION_IDLE_MS`, `SHARED_SESSION_MOST_MS`),
  noted as seen each minute rather than each hour. An open page asks the server something every ten
  seconds, so the server's 30 minutes end only a page closed; **the page itself signs out after 30 minutes
  with no typing, clicking, scrolling or touch** (`signOutWhenIdle`).
- **No passkey left on the computer.** Approved from the Kuraa app (or from a browser signed in), a
  shared computer is signed in at once (`/auth/api/pair/<id>` answers `signed-in`): the approval is what
  proves who they are, as it was before the passkey was made. Where a passkey must be made (joining,
  recovering), it is asked for on a phone or a security key, not on the computer
  (`preferredAuthenticatorType: 'remoteDevice'`: WebAuthn's `hybrid` hint and a cross-platform
  authenticator). **Your sign-in…** does not offer **Add a passkey** there.
- **Said in Settings › You**: *Signed in as on a shared computer: nothing of yours is kept in this browser,
  and you are signed out after 30 minutes unused.*

## Room for switching between people later

Not built: one browser with several people signed in at once, switching between them. *Decided against in [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md): a browser's own profiles do it.* What this leaves
for it: each seat's storage is already apart, so several can sit side by side in one browser and none need
be forgotten to switch; switching is a scope set again and the page loaded again. What it would add: more
than one session in the browser (one cookie holding several, or one named for each seat, `__Host-` cookies
being for the whole host), a chooser on the sign-in page, and the gateway taking the seat from the request
as well as the cookie. Until then, two people at once use two browser profiles, as two people at one
computer use two logins (0035).

## Tests

`packages/feature-kit/test/storage.test.ts`: each seat's keys and databases apart, this computer's own as
they were, nothing kept on a shared computer, forgetting one seat's and no one else's (where the browser
lists its databases and where it cannot), never throwing where storage is blocked. `web.test.ts`: the seat
in the page; a shared computer's cookie without `Max-Age`, its page and `/me` saying so; approved from the
app, signed in at once with no passkey made; recovering on one, the passkey asked of a phone or key.
`signin.spec.ts`, in Chromium: every key the app keeps is the seat's, the rooms' cache too, and signing
out leaves none; at a library's computer, approved from the app, in at once, Settings saying so, and
nothing kept.

Seen while testing, and fixed: with a browser's page open, the server took minutes to close (a nightly
update's restart held up with it). Its web side waited for every browser connection to end (`server.close`)
before ending them (`closeAllConnections`), where the hub ended them first; now it ends them first too, as
does the port 80 redirect. `signin.spec.ts` closes the server with its pages still open, in under ten
seconds.

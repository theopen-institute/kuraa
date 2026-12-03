# 0260 · A host with libgit2 alone, as a phone runs it

With [0253](0253-libgit2-keeps-the-working-tree.md)–[0259](0259-packs-sent-as-made.md), `LibgitRepository` answers
everything a host asks of git for its own work. Whether a host works with no git program at all, as a phone's must
([0221](0221-a-host-on-phones.md)), is a question the suite can answer on a computer: so it may now be asked to.

## `KURAA_GIT=libgit2-alone`

As `KURAA_GIT=libgit2`, and with no git program beside libgit2: what still needs one throws `NotHere`, as on a
phone. For tests and for trying it, not for use: a computer keeps the program beside libgit2 (0248).

## What the suite found

Run so, the host's and the server's tests (1,183) first failed 110. Their causes, and what was done:

- **A device that fetches only by packs could not join, nor copy a seat, nor fetch from a device met again.** It
  fetched by packs only from a device whose hello said it serves them; a device says so only to one it has let in,
  and its hello often goes before that (a device joining, a seat's copy weighed by its person's computer, a link made
  again). The program, beside libgit2, fetched by git's protocol then, so nothing showed it. Now a device whose git
  fetches no other way asks any device it has let in for packs, whatever its hello said; one too old to serve them
  refuses, and that is said (transfer.ts, `packLink`). A computer with the program fetches as before.
- **Serving git to git** (`/git`: a clone, a push over HTTP; seven tests): the program's, as 0248 says. A host with
  none answers it with an error. Servers and computers keep the program for it.
- **Two tests** count what the git program runs (safety.test.ts, `programOf`): there is none to count.
- **Three or four of the sessions' tests** (who leads a room, 0077, 0246) failed in each run with libgit2 alone, a
  different few each time. Not git's doing, nor the fetches refused right after pairing that the logs showed first
  (harmless: tried again once let in). The tests open a document on one device, then at once on another, and take
  the first to lead. Its word that it has the document open takes some 20 ms to arrive; libgit2 opens a room faster
  than the program does, so the second device often looked before it came, found no session, and started its own.
  The two sessions met, and the one kept (the lower id, 0077) was chance: so, half the time, was which device led.
  The host does as designed; the tests now wait, before a device opens the document, until it has heard of the
  sessions of the devices linked to it (sessions.test.ts, `heard`), as someone opening it a moment later would. (CI
  showed the same on a busy runner, and that fix came to `main` from there.)
- **One of the links' tests** (an id followed as its document is moved outside the app, links-feature.test.ts) failed
  now and then with libgit2. The watcher (chokidar) tells of a file gone only once it has seen it come: a file the
  app had just made (renamed in the app), moved away by another program a moment later, was never said to be gone,
  and the old path kept its id beside the new. libgit2's quicker rename only made the moment shorter. Now the feature,
  seeing an id come to a path where another had it, reads the other (as it already did, to tell a copy), and where it
  was moved, takes that path as it is now (links, `copiesOnDisk`).

The seven of `/git` are skipped where there is no program (`SERVES_GIT`, in their files); the two that count the
program's runs count none where there is none, and still check what they check of saving and of repositories inside
the workspace. After: none fail. Run so, the integration tests passed (670, with 9 skipped), and the sessions' file
four times over, where three or four of its tests had failed in every run.

## iOS

libgit2 built for iOS, the device and the simulator, as 0227 records: not yet loaded in bare-kit (the app, 0221's
step 8).

## Not yet

- **Each libgit2 call holds the host's thread**: es-git's calls are synchronous, but for the network's. Before
  libgit2 is the default, the slow ones (status of a large workspace, a pack made, housekeeping) want running off
  it, in a worker or es-git's async tasks.
- **`KURAA_GIT=libgit2-alone` in CI**: the tests hold there now; a job of its own costs CI's time, the owner's to
  choose.

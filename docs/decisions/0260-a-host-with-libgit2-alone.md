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
- **Three or four of the sessions' tests** (who leads a room, 0077, 0246) fail in each run with libgit2 alone, a
  different few each time, each passing on its own; with libgit2 beside the program (packs on) and with the program
  alone, all pass (two runs each). The hosts' logs show fetches by packs refused right after two devices pair
  (`the stream ended before its frame`: the other device had not let this one in yet), the fetch then waiting for
  its retry. Why that tells with libgit2 alone and not beside the program, where git's fetch is refused the same
  way, is not found yet: open.

After: 13 of 1,183 fail: the seven of `/git`, the two that count the program, and the sessions' few.

## iOS

libgit2 built for iOS, the device and the simulator, as 0227 records: not yet loaded in bare-kit (the app, 0221's
step 8).

## Not yet

- **The sessions' tests with libgit2 alone**, above: found and fixed before a phone runs a host.
- **Each libgit2 call holds the host's thread**: es-git's calls are synchronous, but for the network's. Before
  libgit2 is the default, the slow ones (status of a large workspace, a pack made, housekeeping) want running off
  it, in a worker or es-git's async tasks.
- **`KURAA_GIT=libgit2-alone` in CI**, once the sessions' tests hold there.

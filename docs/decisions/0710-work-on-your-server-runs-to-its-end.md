---
status: done
area: servers
changes: [0073, 0709]
---
# 0710 · Work on your server runs to its end

> Builds half of [0073](0073-encrypted-spaces.md)'s item 7 (*work you started there keeps it until it ends, at most a
> day*), which [0709](0709-a-servers-keys-open-only-while-you-are-there.md) put off; the other half, an ask from a
> device of yours opening it, waits for sealing.

**Status: asked for by the owner (2026-12-13), after 0709; built.**

## What was there

A server made your device (a seat, 0702) runs while a page of it is open, and stops 15 minutes after the last request
with no room open. Stopping closes each workspace's host, and closing a host interrupts its runs, drops those queued,
and gives up renders waiting their turn; joins and copies under way are told to stop. So a long run (an R script, a
render to PDF) started in a page and left to finish was killed a quarter of an hour after the page closed. This was so
before 0709; since 0709 a stopped seat cannot start again until you sign in, so nothing could have finished it for you.

## What is decided

1. **Work you started there runs to its end, a day at most.** At each look over the running seats (once a minute), a
   seat with no page open and no request for 15 minutes is stopped only once nothing is under way in it: no run, of
   any document, running or waiting its turn; no render; no join or copy (`Hub.workUnderWay`, from `Runner.busy`,
   `Renders.busy` and the hub's joins and copies under way). Once that work is done it stops at the next look, as an
   unused one does. A day after the last request it stops whatever is under way (`WORK_MOST_MS`), and says so in the
   log. *Built.*
2. **Its keys stay open meanwhile, as they are while it runs.** Nothing is opened for this: the seat's vault key is
   already in memory while its hub runs, and stays so until it stops. That is the time 0709 calls *while you are
   there*, stretched by the work you left running, as 0073's item 7 has it.
3. **What ends a seat still ends it at once.** A seat blocked in a workspace, removed by its person, or left out by
   their move (0709) is removed whatever is under way: its work goes with it.

## Known limits

- **Signing out does not stop the work.** Ending your sessions there (signing out) closes the
  pages; work under way runs on to its end, at most a day. Removing the server from your devices stops it.
- **A runner's idle session is not work.** An R session kept warm for the next run (an hour) does not keep the seat
  running; only a run does.
- **Nothing shows that it runs on.** The server's log says when a seat stops; the app does not yet say that a seat is
  running on for work.

## Later

- An ask from a device of yours opening the seat (0073's item 7, its other half), with sealing. *Done in [0073](0073-encrypted-spaces.md)* (step 4b:
  the device ask, and work waiting for your server device opening it).

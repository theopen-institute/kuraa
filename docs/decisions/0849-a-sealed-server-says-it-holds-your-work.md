---
status: done
area: sync
changes: [0112, 0459]
---
# 0849 · A sealed workspace's server says it holds your work

> Seen by the owner (2026-12-16): a sealed workspace's server, online and up to date, said in red under People *Has not
> taken in your latest work since 12:11 PM*, and `server status` said *work last brought in not since it started* for
> every workspace it held, three hours after it restarted to 0.32.2.

**Status: built.** Both were false. A member's device said a server holds its latest work where the server's branch, as
the server says it, has that work in it (0112, 0459); and a server said when it last took work in as a fetch went
through. A server of a sealed workspace has neither: it is said no branch and fetches none (0757), and carries the
members' sealed pack logs instead (0073, step 4). It still had its plain copy of the branches from before the workspace
was sealed until 0.32.2, which lets go of it (0832, step 6), so the warning came as it restarted to that release, and
stayed for good. After ten minutes of it, members also stopped relying on the server to pass work on.

## What changes

- **A sealed workspace's server says how far it holds each log of the workspace's history**: the everyone-space's
  (0757), one for each member's device. It says so with how it stands (its `health` word: `logs`, a log's key → the
  length up to which every block it keeps of it is there). It says this as it meets a member, every five minutes, and
  a second after blocks of a log it carries stop coming.
- **A member's device holds its latest work held** once its last pack has that commit in it, and the server holds its
  log to where that pack ends. Before it is packed, or before the server has the pack, it is on its way (*Taking in
  your latest work…*), and *behind* two minutes later, as before.
- **A server that says nothing of logs** (one of a release before this) is said neither to hold your work nor to lack
  it: no line, and still relied on.
- **Sealed work taken in is work brought in**: blocks of a log it carries count as a fetch's work does, so its members see
  when it last took work in, and `server status` and its metrics say it too.

## What does not change

- A server of a workspace not sealed, and every member's device, are told apart by their branches as before.
- The lengths are the server's word, as its branches were (0112): shown, never trusted to pass work on. A member's
  device fetches from another member directly where no server's fetched branch holds that member's work (0121, 0243),
  and lends its own blocks to a carrier only on a proof (0756).

---
status: done
area: servers
---
# 0153 · A hold counts the workspaces that open

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Replaced by [0284](0284-a-server-takes-every-release.md).
<!-- /made -->

> Follows [0112](0112-server-hardening.md) and [0121](0121-server-review.md) (a release that changes
> the protocol, held until devices of two of a server's workspaces run it) and
> [0151](0151-the-git-a-server-runs.md) (a workspace whose folder is gone).

*Undone by [0284](0284-a-server-takes-every-release.md): nothing is held, so nothing is counted.*

**Status: built.** A server on 0.13.1 holding two workspaces, one of whose folders had gone, was
not taking 0.14, whose protocol is 14, while its members' devices ran 0.14.1 and so no longer
synced with it.

## What happened

A release that changes how devices sync is held until devices of two of a server's workspaces run
it, or of its one if it holds one (0121), so one member cannot switch every other workspace's
members off. The server counted its workspaces by its list (`listing().workspaces.length`): two.
The one whose folder had gone does not open, so no device of it ever connects to say what it runs,
and the hold waited for a second workspace that could never answer.

(The same server had put 0.13.2 in place for the night and then gone back from it: its 0.13
launcher counted each `kuraa-host` command, `server join` and `server status` among them, as a
start of the waiting version. [0136](0136-what-a-review-of-the-whole-application-found.md) made
only the service's own starts count, from 0.14 on; nothing more to change there.)

## What changed

- **Only workspaces that open count.** The hold asks the hub how many of its workspaces open
  (`openWorkspaces`: listed without an error); one whose folder is gone, or that fails to open, is
  not waited on. With none left that opens, one device of any workspace is enough, as before.
- A workspace a server was taken out of still counts while its copy is kept (a week, at most), as it
  opens; it goes from the count once its copy is deleted.
- Running a server says what an operator sees meanwhile: a hold waits on workspaces that open, and
  only the service's own starts count against a new version (up to 0.13, each command did).

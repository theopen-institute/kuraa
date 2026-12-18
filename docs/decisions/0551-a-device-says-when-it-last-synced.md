---
status: done
area: sync
---
# 0551 · A device says when it last synced

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0890](0890-a-testers-fifth-round-the-quick-ones.md), [0896](0896-behind-since-the-oldest-work-it-lacks.md) and [0900](0900-a-testers-fifth-round-second-quick-batch.md).
<!-- /made -->

> Asked by the owner (2026-12-08): *"Servers say when they were last synced, but can you do the same with users'
> devices?"*

**Status: built.** It adds to a workspace's People ([0068](0068-people-and-their-computers.md),
[0111](0111-people-first.md)) and its devices' lines ([0053](0053-reaching-each-other.md)), which
said how a device is connected, or when it was last seen, but not whether it has your work. A server's view already
said so ([0112](0112-server-hardening.md), [0459](0459-a-server-never-said-to-hold-what-it-lacks.md)): *Holds your latest
work*, *Taking in your latest work…*, *Has not taken in your latest work since …*.

## What changes

- **Each device's line says whether it has what was written on this computer**, after how it is connected, in a
  person's view and among the computers no one is known to own:
  - connected: *synced* where its branch, as it last said it, has this device's latest commit in it; *syncing…* for
    the first two minutes it has not (work on its way, never said to be synced before it is, as 0459); *not synced
    since* the time it first had not, in the warning colour, after that;
  - not connected: *last synced* and the time it last had it, if it ever did.
- **"Synced" is one way: it has yours.** It answers *is what I wrote safe on my other computer?*. Whether you have
  its work shows as its edits arriving here; a device's work is fetched as soon as it says its branch moved.
- **Worked out as a server's was** (0112's check, made for every device of this workspace, not one of a separate
  workspace met through it): from the branches each device says it has, on each change and in its hello. Looked at as
  People reads the devices, each minute while connected (every five while saving battery, 0389), and once more as the
  link closes, so a device that went with your work says it synced then.
- **The time is kept between runs**, beside when it was last seen (`synced` in `.git/kuraa/hints.json`): at most every
  five minutes while it holds your work, and at once as its link closes. A removed device's is let go of with the rest.
- **A server's line says nothing new while connected**: its view says it in its own words already. Offline, it says
  when it last synced as any device does.

## What does not change

- **Settings › You › Your devices** still says when each was *seen*: it lists your devices across all your workspaces,
  and syncing is per workspace, so one time there could hide the workspace a device is behind in.
- **`kuraa.sync-state` 1.0** is as it was: `lacks-yours` is a server's alone, as its documentation says; a member's
  device connected stays `up-to-date` there, and the warnings (0377) are unchanged. A device of a person behind is
  not something wrong: it may be busy, or catching up.
- A device reached only through another says nothing new while so: its branches are not said to this device.

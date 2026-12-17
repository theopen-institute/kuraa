---
status: done
area: sync
changes: [0327, 0383]
---
# 0861 · A phone's round in the background syncs with its backup too

**Status: asked for by the owner (2026-12-16), from the open list; built.** A phone woken by the system to sync (0327)
reached its workspaces' devices, and nothing else. A workspace's personal backup was pushed to only while the app ran,
and fetched from only then: 0383 left *a background round that fetches from the backup* for later, as each round has
under 30 seconds, which devices need first. So a phone whose computers were off when it was woken brought nothing in,
though the laptop had pushed the day's work to the backup before it closed.

## Decided

1. **Each workspace that keeps a backup syncs with it in the round** (built: `Hub.round`, `Host.backupRound`,
   `Backups.syncWithin`): fetched, merged and pushed, as the backups' own clock does (0389), each backup at once.
2. **The devices first.** A workspace's devices have the round until they are in step (0327's `settle`); its backup
   then has whatever is left. Where they are not in step by then, the backup has the round's last eight seconds
   (`BACKUP_SHARE_MS`): a fetch and a push to a git host, each a second or two, with room for one refused and tried
   again. A workspace with no backup leaves its devices the whole round, as before. A round too short to share (under
   sixteen seconds) is the devices' until its end.
3. **As the budget says (0389).** Offline, nothing is tried. Saving data, only what is waiting is pushed: the backups'
   clock stops then, and a save's push still goes.
4. **What is not done in the time is left going**, to end in the background or be tried at the next round or as the
   app comes back: under Bare a git call cannot be stopped (0383).
5. **Said in the round's line** in the phone's log: *… 2 of 2 synced with their backups*.

For every device's hub, as a phone is not a special case; only a phone is woken for rounds today.

## Not decided

- Whether a round should reach the backup before the devices where none of them has been seen for a long while (the
  laptop shut for the weekend): the devices are waited on until the last eight seconds now.

## Later

- Tried on the iPhone over days: how often a round reaches the backup in its time, from the round lines.

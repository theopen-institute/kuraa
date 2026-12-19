---
status: done
area: people
changes: [0744, 0756, 0862, 0868, 0870, 0876, 0923]
---
# 0924 · Every Health line said plainly, with what to do

**Status: asked for by the owner (2026-12-19), after 0923: *"are there other health lines that can be cleaned up? This
should be simple and clear, with obvious actions."* Built.**

## Decided

1. **Each line says what is wrong in one plain sentence, then what to do, or that nothing needs doing.** The words
   the app uses inside are left out: *let go of* (an old version this device does not keep), *settled* (confirmed by
   the owner's device), *records* (changes to the workspace's people, devices and permissions), *the policy* (who may
   do what), *mended* (repaired). Where someone has to act, the line names who: *whoever runs it needs to free up
   space*; *ask an admin for a new invite link*; *check it in Settings › Components › Personal backup*. *Built*
   (strings: `health`, `syncTrouble`).
2. **A button where the app has the answer.** *See People* stays where People tells it in full, and now on the line of
   unusually many changes too. *Add a server…* is on the two lines a server answers (a workspace only your devices keep,
   0862; no device keeping every version, 0771), where this person may add one; it opens the same dialog as People's
   own button. *Built* (workspaceHealth.ts, WorkspaceHealth.vue).
3. **What a server did, said rightly.** Among changes made through a server (0870), a device removed was said as
   *removed a space*, and an invite link revoked as *took a file out of a space*: now *removed a device* and *revoked an
   invite link*. *Built.*

# What must always be true

Written on 2026-12-25 before reading any code, earlier audit, decision record or fix on these paths.
Each rule is numbered so that a broken test or a past failure can name the rule it breaks.

## A way in ends, one way or the other

- **R1. In or not in.** A device that is added, recovered or signed in ends up either fully in
  (it has the person's identity, the settings, and every workspace the person has, each one syncing) or
  clearly not in (it holds nothing that makes it look in, and the other devices do not list it). There is no
  lasting state between the two.
- **R2. Stopping is safe.** The app may be stopped, the network lost or the phone put in the background at
  any moment of any path. Nothing is damaged, and nothing is left that only the person can untangle.
- **R3. It finishes by itself.** A path that was begun and accepted finishes later without the person doing
  it again: when the app starts again, when the network returns, when the other device comes back. The
  person never has to know that there were steps.
- **R4. Doing it twice is the same as doing it once.** Repeating any path (the words typed again, the button
  pressed twice, the link opened twice, sign-in repeated) changes nothing the first time did not.
- **R5. One device is one device.** Signing in again, recovering, updating or reinstalling-with-data never makes
  a second device of the same one, and never leaves the old one listed beside the new.
- **R6. Both sides agree.** When a path has ended, the device that came in and the devices that were there
  say the same thing about it: the same devices, people, servers and workspaces. Where they do not yet,
  they come to agree without anyone acting.

## Keys and what depends on them

- **R7. No orphan keys.** No workspace, settings store or identity depends on a key that no device in use
  holds. Whatever is needed to read or to write is held by at least one device that is in, and reaches
  every other device that is in.
- **R8. A new device can read what it is given.** A device that is in can read every workspace and the
  settings it is shown, including what was written before it came.
- **R9. Out means out.** A device, person or server that was removed cannot read what is written after, and
  cannot write what the others accept. Removing as lost holds even if the removed device comes online
  later with everything it had.
- **R10. Removing does not hurt those who stay.** After a removal every remaining device still reads,
  writes and syncs everything, without acting.
- **R11. Nothing depends on one device being there.** Losing any one device, the first one and the primary
  one included, with no warning, leaves the others able to do everything: write, add and remove devices
  and people, and (with the recovery key or another device) go on. If one device does have a special
  role, the role moves without that device.
- **R12. Two at once is safe.** Two devices acting at the same moment (both adding, both removing, one
  removing the other while it writes, both taking the primary role) end in one state all agree on, and no
  one's act silently vanishes.

## Work

- **R13. No work is lost.** No path loses writing: not what was unsent on a device when it was removed,
  reconnected or signed out, and not what others wrote meanwhile. Work that cannot be merged is kept and
  shown.
- **R14. Coming back brings the work back.** A device that was removed or lost and comes back in by any way
  has its unsent work put where the person finds it.

## One fact, one place

- **R15. Each fact is kept once.** Whether a device is in, who the person is, which workspaces they have,
  who writes the log: each has one place that decides. Anything else is made from that place and can be
  made again from it.
- **R16. The same thing is done the same way.** Paths that bring a device in do the same steps in the same
  order with the same code, unless there is a reason that can be said in a sentence.
- **R17. What is on disk is enough.** After a restart the device knows from disk alone what it is in the
  middle of, and goes on. Nothing needed to finish lives only in memory, in a page, or on the other device.

## What the person is told

- **R18. "Done" is true.** The app says a thing is done only when it is: on every device that the claim is
  about, on disk.
- **R19. Waiting is said, with what for.** While a path is unfinished the app says so, says what it waits
  for (the other device, the network, the server), and the message goes away by itself when it is over.
- **R20. A failure says what to do.** When a path cannot finish, the person is told once, in words that say
  which device to act on and how; and acting as told works.
- **R21. The app never asks for what it could do.** The person is not asked to reconnect, re-add or restart
  to repair something the devices could repair between themselves.
- **R22. Every device shows the same picture.** The list of devices, people and servers and their states is
  the same on every device that is in, and matches what is true.

## The same in every runtime

- **R23. Node and Bare alike.** Each rule holds on the desktop's runtime and on the phone's, and between
  them, whichever side closes a stream first or goes to the background.
- **R24. Old state is carried.** A device coming from an older version ends in the same state as one that
  began on this version; none is stranded by an update.

## Two versions together

Devices do not all update on one day, so R6, R13 and R24 hold between a release and the next too. `versions.test.ts`
asks it of your settings, which every device of yours writes. It needs the earlier release beside this checkout, and is
passed over without it:

```
git worktree add --detach .claude/worktrees/before v<version>
# in it: pnpm install, node core/git-native/build/build-es-git.mjs, node core/host-bare/build.mjs
KURAA_TRIALS_BEFORE=<its folder> TMPDIR=/private/tmp/<short> pnpm exec vitest run --project trials dev/tests/trials/versions.test.ts
```

Days and weeks pass by the devices' clocks set ahead (`clock.mjs`): Node devices only.

---
status: done
area: people
changes: [0806]
---
# 0828 · One recovery, pushed or pulled

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0830](0830-your-servers-carry-your-settings-sealed.md), [0863](0863-a-recovered-copy-waits-for-the-spaces-you-read.md) and [1130](1130-a-dht-node-kept-once-and-places-announced-at-once.md).
<!-- /made -->

**Status: decided by the owner (2026-12-15); built.** Asked how 0806's server-based recovery and the open idea of a
member's link at the door differ, and whether they could be one process with two ways in, *push* (you name a server)
and *pull* (you are handed an invite), the owner said: *"Yes, write the record and build it."*

## Why

0806 made the recovery key find your servers: they wait at a meeting point made from your backup key and answer its
holder, sealed to it, with your log and your workspaces. Someone with no server of theirs found nothing: their
workspaces live only on the computers of the people they work with. Joining by a colleague's invite link instead made a
new identity first, after which the recovery key was refused (it is not that identity's): they came back only as a
successor (0738), their own identity lost though they held its key. 0806 left it open (*Not decided*: a link from
someone in one of your workspaces, at the door).

The two differ only in how the first device is reached and who answers. After that they are the same steps: prove the
backup key, be told your log and your workspaces sealed to it, recover your identity from that log, and come back into
each workspace as yourself, one of your devices, since you are still in it.

## Decided

1. **One process, two ways in.** A recovery finds a place that holds your log; proves it holds the recovery key (the
   backup key's XEdDSA signature over the connection, as 0806 step 2 asks); is told, sealed to the backup key, your
   log and the workspaces it holds that you are in; recovers your identity from that log (the one `recoverIdentity`,
   0753); and copies each workspace from whoever answered, as a device of yours copies it. Only the first step differs:
   - **Pushed**: your servers, found by the key alone at your backup key's meeting point, or one named by its address.
   - **Pulled**: a link handed to you by someone in one of your workspaces. Its workspace's meeting place is asked, and
     your backup key's too, together.
2. **Each person in a workspace has a meeting place there**, made from the workspace's ID, which every invite link
   carries, and the backup key their log names now (`meetingPlaceOf`). Every device that syncs a workspace waits at each
   of its people's places: a person's hub for the workspaces it holds, and a server for the workspaces it holds as well
   as at its people's backup keys. The link is used for nothing else: proving the backup key is what lets anyone
   answer, so it grants nothing new, and any link to the workspace does, even one used up or expired. Made from both,
   not from the ID alone, so that a link by itself (forwarded, or kept by someone since taken out) finds no device and
   shows no one which devices wait there or where they are: to find one, you must know a backup key of someone in the
   workspace too, which only their recovery key and the workspace's own records give. It costs one announcement on the
   DHT for each person in each workspace a device holds, made again as people come and as backup keys change (looked
   at every minute).
3. **A member's device answers** the holder of the backup key of someone in a workspace it holds: that person's log
   (the longest the workspaces there know), and each workspace there that they are in now, as a device of theirs copies
   it from this one. Not their settings, which only a server device of theirs keeps. It answers no one taken out of a
   workspace or gone from it (only the workspaces whose policy has them in now), no identity in dispute (a recovery key
   used twice: 0702), and no more often than a meeting point answers anyone (ten asks a minute from one address). Its
   answer says it is a member's (`member`), so the door says whose device it was.
4. **Coming back in** needs no one to let you in: you are still in the workspace, and once recovered, this device is
   one of yours, let in by what its records show (0072), as after any recovery.

## What the people involved see

- **At the door** (*I have my recovery key*): the field *Where to look* takes a server's address or an invite link. What
  was found says *Ada's server*, or *a device of Bo's*, beside the workspaces it holds.
- **Someone asked for a link** makes one as for anyone; nothing more is asked of them, and they see no one join, as you
  were in already. Their device must be on and have Kuraa open while you recover.

## Steps

1. **The meeting place and its answer**: `meetingPlaceOf`, `listenAtMeeting`'s `places`, `askMeetingPoint`'s
   `workspace`, `Met.member`, `together`'s `members` (meeting.ts). *Built.*
2. **A hub's devices wait at their workspaces' places** (hub-meeting.ts): started once the hub syncs a workspace, on the
   network its workspaces use, under a key pair made anew at each start, at one place for each person in each; looked at
   again as a workspace opens and every minute (one that begins to sync, a person come in or a backup key named waits
   within a minute); answering from `HubNodes.meetingFor`. A server waits at its
   workspaces' places on its own meeting point, and answers someone in one who is not one of its people from the same.
   *Built.*
3. **The door takes a link** (`findByRecoveryKey`: a `kuraa-invite:` code asks the workspace's place and your backup
   key's at once; the client's field and the found line). *Built.*

## Not decided

- Whether members' devices also wait at the meeting points of the people in their workspaces' (by their backup keys),
  so that even pulling needs no link: one topic more on each device for each person it works with.
- Spaces only you read, recovered from a member's computer alone: in a sealed workspace a device of full history
  carries the sealed packs and X-Wing lockboxes of the spaces its person does not read (0073, step 6; 0755), so they
  should come back with the backup key as from a server. Not yet tried by a test; not from a device whose person chose
  past versions fetched when opened (experimental, 0803: it carries nothing for others), nor in a workspace still
  unsealed, nor where a lockbox was sealed to the backup key's X25519 half alone. *Done in [0863](0863-a-recovered-copy-waits-for-the-spaces-you-read.md): tried by a test, which found the
  copy's cutoff said before the space came, now waited for; the exception for past versions fetched when opened is gone
  since [0829](0829-carrying-apart-from-past-versions.md); a lockbox sealed to the X25519 half alone, and a workspace
  still unsealed, stay as they were.*

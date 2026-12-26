# Conclusions to try to disprove

Each is a claim about Kuraa at commit e30ec1f82 (0.37.2). "Shown" names the throwaway trial in `audit/sim/` that is
said to show it; "read" means it rests on reading code only.

## Claims of fact

C1. **Reconnect… gives the device a new signing key each time and nothing removes the old one.** After two reconnects a
person with two devices is shown four, on both devices. Shown: `s03-reconnect.mjs`. Code: `peers/holder.ts:84`.

C2. **A workspace's primary device is a signing key, so a Reconnect on that device leaves the workspace with no working
primary device**: every device, the reconnected one included, says the primary device is elsewhere, and changes stop
being settled. Nothing mends it without a person. Shown: `s08-writer.mjs`.

C3. **A device being added by its words that stops between keeping the vouch and writing `you.taking.json` is left signed
in with a settings store of its own that never meets the person's, and nothing resumes it.** In part of that window
the holder's page has already said it is one of your devices. Shown: `s02-crash-new-device.mjs` (k=2…5 of 34;
k≥6 always recovers).

C4. **The same window on a Reconnect leaves the device with a new key and still cut off**, while the holder says "The
other device did not finish". Shown: `s06-phone-runtime.mjs` with `MODE=reconnect CRASH='vouched\.json$'`.

C5. **Devices find each other at addresses made from the workspace's secret (and the settings store's), every removal
of a device that signs there makes that secret anew, and the others listen under the present secret and the one
before only.** So a device that was off during two such removals can find no one, in the workspace or in the settings,
for good, and is told nothing (it shows the others as offline, and does not say it is cut off). With one removal it
recovers. Shown: `s05-behind.mjs` (ROT=2 and ROT=1). Code: `peers/nodeTransport.ts:414-446`, `peers/workspaceSecret.ts`.

C6. **A device removed as lost is never told so**: on again, it shows the other devices as offline and says nothing of
being removed. Shown: `s04-holder-and-removal.mjs`.

C7. **With the device holding the identity key off, the person's other devices can neither add nor remove a device**
(428). Shown: `s04`. The only way round is the recovery key.

C8. **Joining by a one-person link is not resumable**: the joiner killed after the admitter has let it in and before
it lists the workspace comes back with no workspace; the link opened again says "the link was used, or revoked"; the
owner's People shows the person as a member with a device. Shown: `s07-join-by-link.mjs` (K=12, 24, 29).

C9. **The first device killed between writing `person.json` and `recovery.json` has an identity whose recovery key no
one holds**, and cannot make another. Shown: `s09-first-device.mjs`. (A window of milliseconds.)

C10. **On this Mac the phone's runtime (Bare, `phone.bundle`) behaved as Node did on every path tried**; the 40 s hang
in closing and the stream-close difference that the note of 25 December proposes were not reproduced. Not shown either
way for an iPhone.

## Claims of structure (what explains the above and the history in `audit/4-history.md`)

S1. **There is no device.** A device is a signing key (new at each Reconnect, sign-in again and recovery), a device key
per workspace copy (new at each join or copy), a box key and an X-Wing key. Roles and lists hang on those keys, and
"your devices" is worked out from whatever workspaces are open.

S2. **Being in is not one fact.** A device is in by its vouch, then separately in the settings store (a workspace of
its own, with its own secret, policy and primary device), then holds the settings key, then is in each workspace, each
by its own steps; a second copy of every workspace's secret is kept in the settings. Each can be in or out apart from
the others, and nothing says which.

S3. **Reaching and secrecy share one key** (C5, C6): what keeps a removed device out is also what the devices left
find each other by, so a device that falls behind is in the same place as one removed.

S4. **Ways in are sequences held in memory on two devices, with no saved intent**, each side saying "done" on what it
did itself (C3, C4, C8). One path of about eight keeps a record and finishes by itself (moving the identity between
devices).

S5. **Single points held by keys**: one device holds the identity key (C7); one signing key is each workspace's
primary device (C2).

S6. **Every way in is its own code**: words, a server, the recovery key (three doors), a link, a second device by the
settings list, a server joining: they differ in order, in what is saved, and in what is awaited.

S7. **Messages are sent and then the link is closed on a timer, with no acknowledgement** (read; `peers/link.ts`,
`hearing.ts:170`, `nodeMembership.ts:242`). Not shown to cause any failure here.

## Verdict claimed

The keys and records are sound enough to keep (the identity's log and recovery key, vouches, policy operations, sealed
content). The structure of membership is not repairable by further special cases: S1, S3 and S4 have to be replaced;
S2, S5 and S6 follow from them.

# 6 · Disproof attempt

Three runs, through the gate (one more failed on my own harness mistake). New trials: `audit/sim/r-behind-server.mjs`,
`audit/sim/r-writer.mjs`. "Run" = I ran it; "read" = code only.

## 1. Each claim

**C1 STANDS** (read). `holder.ts:84` makes a new key whenever an identity is here; the holder's add
(`person-routes.ts:61-83`) revokes nothing; the page lists every key as a row (`YourKeys.vue:450`). 1025's Later
already admits it.

**C2 STANDS, wording must change** (run, `r-writer.mjs`). After Reconnect both devices say `writer: elsewhere`,
settled 4 of 11. But a guest still joined (201) and files synced both ways: nothing stops for the user except settling.
There is a way out, in two steps nobody would find: Confirm changes on this device first answers 409 "Try again once
it has finished syncing" (false); after the key left behind is removed on the holder, `canTake` appears, Confirm
answers 200, settled 12 of 12 on all three. That removal makes every secret anew.

**C3 STANDS** (read). `you` lives only in the reply's closure (`pairing-routes.ts:150-166`); with no
`you.taking.json` a device founds its own store (`youStore.ts:334, 385-389`). Answering before the settings are taken
was 1035's deliberate choice.

**C4 STANDS, and is understated.** No kill is needed: `await host.person.comeBack()` runs before `youJoin`
(`pairing-routes.ts:163-164`); if it throws or hangs, `you` is lost the same way.

**C5 WEAKENED: REFUTED where the workspace has a server** (run, `r-behind-server.mjs`, ROT=2, as lost). The tablet,
two removals behind, had the missed file in 1 s: "disruptive-practice connected", "laptop connected (TCP)", "the
workspace's secret was made anew; finding the devices by the new one". A server is under its own device key
(`nodeTransport.ts:406-409, 604`), a member by the records is let in without the secret and handed it
(`hearing.ts:446`, `node.ts:700`). The owner's real workspaces have a server; the trials had none. Paired servers
carry the settings store too (`yourServers.ts:18`), so the settings half probably mends likewise: not run. "Told
nothing" is a harness artefact as well: after 30 minutes the page says "No other device has connected since … They may
be offline, or this device was removed" (`DevicesSection.vue:132`, `peopleView.ts:131`). Reword: only sets of devices
with no server, and nothing said for 30 minutes, then a guess.

**C6 STANDS, wording must change.** The code says so itself (`peers.ts:206`). The telling 0433 built
(`hearing.ts:323`) needs a proof, a proof needs the secret, so since 0916 it is dead code; with a server too (the
server's log in my run: "turned phone2 away: not in this workspace"). But the 30-minute line above exists, so "says
nothing" is wrong.

**C7 WEAKENED.** Deliberate (0702: the key never copied). The recovery key is not the only way round: an identity
kept on a server signs adds and removals there (`person-routes.ts:68, 165-169`).

**C8 STANDS** (read), for ordinary devices only. A server's join is already resumable: a mark and a kept device key
(`hub-joins.ts:34, 230, 284`).

**C9 WEAKENED.** Foreseen: a mark written first makes You say the key was never saved (`person.ts:505-509`). Signing
out and starting over loses nothing at that moment. Not structural.

**C10 STANDS** as worded; it says nothing about iOS.

**S1 WEAKENED.** There is a device key that survives: the X-Wing key, which 1029 already uses to tell "which computer
it was". Nothing else hangs on it. The defect is real (C1, C2).

**S2 STANDS.**

**S3 WEAKENED** to sets with no server (C5).

**S4 WEAKENED.** "One path of about eight" is wrong: `you.taking.json` (1018), `move-in.json`, `moves-made.json` and
the server's `.joining-` mark all save intent. The auditor's own data (k≥6 always recovers) shows the saved join works;
it is written too late.

**S5 STANDS**; the identity half is a decision (0702), the writer half too (1021, to end two-chain forks).

**S6 STANDS**, and is the strongest: in each case the server branch has the right rule and the device branch lacks it.

**S7 STANDS as read**, explains nothing shown.

## 2. Missed or backwards

- No trial has a server or the page. The claims that mattered most (C5, "told nothing") changed with either.
- The design proposed as new is already in the code, in the server branches: a rendezvous key that does not depend on
  the secret, a resumable join with a kept device key, a store never founded while one is awaited
  (`youStore.ts:387`), acts signed where the identity is.
- A server is sealed no secret at all ("sealed to no key of this device's") and waits to be handed it. In my run the
  device that had been behind handed the server the newest one. Worth a look.
- No test covers a device removed while off learning of it; 0433's and 1004's "told it was removed" was never true
  after 0916.
- History: recurrences 3 (words not found), 4 (joins stalling on streams), 8 (phone back from the background) and 10
  (versions) are not explained by S1–S6. Nearly every record says "not yet tried on devices". Releasing untried is a
  cause the list leaves out.

## 3. The case against the verdict

Four changes, each copying a rule that exists: (a) Reconnect asks with the device's own key where the identity is the
same and the key is not cut (`holder.ts:84`, about ten lines): C1 and C2 go; (b) the settings' source kept on disk
with the vouch, before the answer, and no store founded on a vouched device: C3 and C4 go; (c) members dialled under
a key that does not change with the secret, as servers are: C5 goes; cost, a removed device can see when the others
are online; (d) the join mark and kept device key for every hub: C8 goes.

Does it hold? Mostly. "Not repairable" is not shown, and "S3 and S4 have to be replaced" overreaches: both are
generalisations of working code. What survives is S1 with S6: roles hang on signing keys, and two code families do the
same job differently. That argues for a simplification (one path, the server's), not a replacement. But (a) and (b)
are the held fixes the owner already called point fixes; unless the device branches are deleted in favour of the
server's, this is round sixteen.

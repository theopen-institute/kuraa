---
status: done
area: people
changes: [0616, 0702, 0708, 0753, 0755, 0761]
---
# 0806 · The recovery key: it rotates, it opens, and it finds

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0828](0828-one-recovery-pushed-or-pulled.md), [0830](0830-your-servers-carry-your-settings-sealed.md), [0862](0862-an-owner-who-lost-everything-and-what-comes-back.md), [0871](0871-nothing-sealed-to-a-box-key.md), [0900](0900-a-testers-fifth-round-second-quick-batch.md) and [0958](0958-left-behind-and-the-statement-named-as-judging-reads-them.md).
<!-- /made -->

**Status: decided by the owner (2026-12-15); all six steps built (0, 4, 1, 5, 2, 3: step 4 before step 1, by the owner's word:
step 1 seals to the backup key's X-Wing half, as 0755 has everything carriers keep).** Asked to advise on recovering with the recovery key alone
(a lost computer, a new one, only the saved key), and then whether shortening the key (0761) had been a mistake: *"Do we
need to reconceptualize the recovery key more broadly? … Having it be 3000 bytes long isn't ideal, but it's better that
it work correctly."* The owner took both recommendations below: the key's three parts, and finding by a meeting point.

## Why

A recovery works only where the device already knows the identity: one that holds it, or holds a workspace of yours.
On a blank device it is refused (*This device knows nothing of this identity yet*, 0761). That is the usual case: the
computer lost, a new one bought, the key saved apart.

0761 was not the cause, and a key carrying the log again would not mend it. The log is the one part a blank device can
take from anywhere: the identity's ID is the hash of its first event (kel.ts, as KERI does), and the key holds the ID,
so a log served by anyone is checked event by event against it. What is missing no key can carry:

1. **Where your copies are.** An address in the key would go stale as servers change; a key is made once.
2. **What opens your own things.** Your settings key (0454), and with it your settings' store (your workspaces, your
   servers, your backups, your credentials), is sealed to your devices' box keys alone. Lose them all and the store's
   copies elsewhere (a server device of yours keeps one, 0384) open for nothing you hold.
3. **The backup key, half built.** The backup key is made from the recovery key (backupKey.ts), and every space's key is
   sealed to each reader's (0073). But nothing called the keyring's `recover` with it, so no recovery reopened a space by
   it; and carriers keep only X-Wing lockboxes (0755), while the backup key has an X25519 half alone (0755, *Later*), so
   a space you alone read comes back from no server.

## Decided

**The recovery key is the root of three things, each made from its seed**, so that it stays the one short line it is
(0761):

| | What it does |
|---|---|
| **Rotating** | Takes the identity back and lets go of keys a thief may hold (0702, 0753): as before. |
| **Opening** | Everything of yours is sealed to your devices **and** to your backup key: each space's key (as now), your settings key, both halves (X25519 and X-Wing). |
| **Finding** | A meeting point made from the key, where the places that keep copies of yours wait to be asked. |

**With your recovery key and any one place that keeps a copy of your things, you get everything back.** The key gains
no power it lacked: whoever holds it could take the identity and then everything else already. What changes is that its
holder can use it.

**The meeting point** is a topic made from the backup key's public half (named in your log, 0702): your servers (0442)
and server devices of yours (0384) can make it, as they hold your log in the records of your workspaces; someone who
knows only your ID cannot. Each waits there, and answers whoever asks, **sealed to your backup key**: your log, the
workspaces it holds that name you (what a copy is made from, 0789), and your settings' store where it keeps one. No
proof is asked, so nothing is signed with the recovery key before it rotates (its public half stays unsaid until then,
as pre-rotation has it); only its holder reads the answer. The cost: members of your workspaces, who can make the topic
too, can find your servers' addresses, which they mostly reach as peers already. Where no server of yours waits, the
door asks for one by address, or for a link from someone in one of your workspaces.

## Steps

0. **The backup key used in every recovery**: `recoverIdentity` makes it again from the line in hand and has each
   workspace's keyring open the spaces you read with it (`SpaceKeyring.recover`), sealing them to this device from then
   on (`spacesReopened` on the person's scope, every workspace of the hub). The command line, which holds no workspace
   open, leaves it to the app. *Built.*
1. **Your settings key sealed to your backup key**, as each new one is made (a recovery makes one anew too): a copy of
   your store anywhere opens with the recovery key. *Built*: to the backup key's X-Wing half alone (step 4), where it is
   named; never to its X25519 half, as nothing kept in your store's copies on servers is sealed but safe from a quantum
   computer (0755). In an entry of its own, `settings-key-backup`, not among the computers' (whose all being X-Wing makes
   the key anew once, 0755's TRANSITION). Sealed by any computer of yours holding the key said now, signed as what is
   sealed to a computer is (`sealedForText`, to `backup`), again where the key changes or the half named does, and in
   each key made anew; taken away where a key is made anew with no half named. `openWithBackup` opens it with the half
   in hand, only where a computer of yours sealed it (anyone with the store may write it): for step 3's door. A Kuraa
   from before reads no such entry and leaves it.
2. **The meeting point**: your servers and server devices wait at the topic and answer sealed to the backup key; the
   address or link asked for where none answers. *Built* (meeting.ts, the host's and the server's), as follows; the
   door that asks for an address or a link is step 3's.
   - **Who waits**: each server, for its owner and admins (0451) and for whoever has a server device on it (0170); for
     each, at the topic of the backup key their log names now (the longer of the log it kept and its workspaces'),
     announced on the DHT again every ten minutes, under a key pair of its own made from its signing key.
   - **Asked by the backup key's holder alone**, unlike the paragraph above: the ask carries the backup key's XEdDSA
     signature over the connection's handshake hash (as step 4 signs with it). Still nothing is signed with the
     recovery key itself, whose public half stays unsaid; and a server hands its sealed answer to no one else, so an
     answer sealed to the X25519 half alone (an identity whose X-Wing half is not yet named) cannot be gathered now to be
     opened by a quantum computer later, and no one learns by asking whether a server waits for a key.
   - **The answer**: whose backup key it is, your log, each workspace of yours it holds as a computer of yours copies it
     (from the server's own device in it, found on the DHT, never the address it takes connections on), what your
     settings' store is taken by where a server device of yours keeps a copy (its workspace, as the computer that gave it
     said it, with no key), and the server's key and name. Sealed to the X-Wing half where a workspace there has it
     named, else to the X25519 half; `none` where it waits for no such key.
   - **Checked by the device**: the log must be the identity the recovery key is for, whole, not in dispute, and must name
     this backup key now; anything not of the right shape is dropped. What several servers say together: the longest
     log, and each workspace once, from every server that holds it (`together`).
   - **By address**: a server's web side says the key it waits under in `/info` (`meet`), unsigned, as what it answers
     is checked and sealed anyway; `askMeetingAt` asks that one server.
3. **"I have my recovery key" on the welcome** (0386's *What is left*): the key pasted; your log found and checked
   against its ID; the identity recovered by the one `recoverIdentity` (0753); this device vouched for; your store
   taken and opened; your workspaces offered as on any computer of yours (0376) and copied from a server (0789) or from
   members. *Built*, as follows.
   - **The door**: the welcome's third way in, *I have my recovery key* (beside *Sign in from another device* and *Use a
     server account*), on a device that runs its host. The key pasted, and, where none of your servers answers by itself,
     one's address. *Next* asks the meeting point (or that server, by the key its `/info` says) and shows what was found
     (your servers, your workspaces) with the keys to keep, as every recovery shows them first (0753: RecoveryPanel);
     *Recover* recovers. Then as the other ways go on: your settings brought, your workspaces ticked to copy.
   - **Recovered by the one `recoverIdentity`** (0753), the log your servers gave heard with the workspaces' (as signing in
     again hears the log kept for you, 0761), so that a device that knew nothing of you knows your identity. What was found
     is kept on the hub for half an hour, for *Recover* to follow *Next*; *Recover* before it is refused.
   - **Your workspaces** the servers hold are offered beside those your settings list (`/hub/api/yours`), as on any
     computer of yours, and copied from those servers (0789's way: sealed to them too, its history coming as your backup
     key opens it), until your settings list them or they are here.
   - **Your settings' store** taken from where a server device of yours took it (its source, `youJoin`), where one was
     found; and its settings key with it: your backup key's X-Wing half is given to the settings key's keeper, which takes
     the key your store says now with it (`openWithBackup`) before it makes one anew (a recovery does: 0454), so what was
     sealed with it before still opens here. Taken only where a computer that is, or was, yours sealed it there (your keys
     now, and those cut: 0806 step 5), which your workspaces say once they are here: meanwhile nothing is made anew.
   - **Your backup key held a while**: both halves kept in memory for half an hour after such a recovery, and your sealed
     spaces opened with them every half minute as your workspaces arrive (`SpaceKeyring.recover`, which seals nothing
     twice); then let go of (zeroed), as also when the hub closes. Nothing of them is written.
   - **What your lost devices did still counts** on a device copying a workspace (0708 kept). A device that judges with
     no base's order yet (one joining or copying, 0616) put who is who first, a recovery among it: the keys it left
     behind were cut before anything they ever signed, so a recovered identity's founding, and every server and person
     its old devices let in, counted for nothing there, and the copy turned its own server away. Now an identity's
     change that leaves keys behind (and its changes after it) is placed as a revocation of those keys is: after the
     last operation its person's own revocations of them had seen, where each has one; else last, cutting nothing, as a
     revocation that said nothing does (policyOrder.ts, `movingOrder`). And a device passes on its person's revocations
     only once it holds the workspace, not while it joins or copies it (self.ts): from one that had seen none of it,
     their cutoff would have cut all the key ever made or did.
4. **The backup key's X-Wing half** (0755, *Later*), so that carriers keep its lockboxes and a sealed space you alone
   read comes back from a server. *Built*, as follows.
   - **Made from the recovery key**, as the backup key is: HKDF over its seed with its own label (`BACKUP_XWING_INFO`),
     taken as an X-Wing seed (backupXwing.ts). Nothing more to save.
   - **Named by the backup key itself**: an XEdDSA signature (Signal's, xeddsa.ts) by the backup key over the identity,
     the backup key and the X-Wing key. Not by the identity's key, which a thief holding it could use to name a key of
     their own and read every lockbox sealed after; and not in the log, which an older Kuraa reads event by event. Only
     the recovery key's holder can make it; anyone can check it against the backup key the log names. Nothing is
     revealed early and nothing rotates. No maintained package does XEdDSA: @noble/curves does the arithmetic, the check
     is noble's own Ed25519 (strict) on the Edwards form of the backup key, so only the signing is ours, and a mistake in
     it fails the check. Deterministic (XEdDSA's `Z` fixed), so every device that makes it makes the same.
   - **Made where the recovery key is in hand**: an identity made, recovered (the next key's), taken back from a server
     (0611); and whenever the key is read here anyway (*Save it…*). Kept beside the person's file (`backup-xwing.json`),
     said in each workspace as a record, `backup-xwing` (its subject the identity, its `box` the backup key), its word
     wholly its signature, passed on by anyone (selfProven), kept once whoever made it, and counted in its identity's
     share (0793), the one for the backup key the log names now first.
   - **Used**: `Identity.sealing` gives each reader's `backupXwing` where the record names it for the backup key their
     log names now. A reader's device seals for that reader's backup to it (no longer to the X25519 half), and seals the
     epochs it opens that were sealed to the X25519 half to it too (`sealToNamed`, as 0777 does for a device's key); an
     epoch sealed to the X25519 half is not made anew for it. A recovery opens with both halves (`recover`).
   - **An identity made before**: Settings › You says once *Use your recovery key once more…*: **Confirm…** where the
     key is still on the device, else a field to paste it. Checked against the backup key the log names now (a key used
     in a recovery since names nothing); nothing rotated. Another device of yours takes the statement from a workspace
     and keeps it, and stops asking.
   - **Older devices** (under PROTOCOL 29, not yet released): they drop the record's kind, seal for your backup to its
     X25519 half alone, and make a new epoch where a newer device sealed one to the X-Wing half, until they update.

5. **What a key made while it was yours, taken from a carrier.** A device took from a carrier only what a reader's
   key made (spaceKeyring.ts, `take`). A recovery that lets go of the lost devices' keys (revoked, as a stolen device's
   are, or left behind) then refused the epochs and lockboxes those devices made: on a blank device, with no other
   reader, a space you alone read stayed shut, its key sealed to your backup on the server and never taken. Now a
   reader's device also takes, from a carrier, what was made by a key that was once a reader's (who.ts's `cut`, given as
   `Identity.sealing`'s `onceOfKey`). Safe as it was: carriers still keep only what a reader's key made, so nothing a key
   makes after it is let go of reaches a reader through them; a lockbox gives its epoch's key or none (the signer checks
   it against the epoch's name); and an epoch by a key no one's now is no head to seal under, the next sealing following
   it with a new one. *Built.* Extended to the pack logs such a key signed, its commits, and your settings, by
   [0830](0830-your-servers-carry-your-settings-sealed.md) (its point 5).

## Not decided


- Whether members' devices wait at your meeting point too, for someone with no server: one topic more on each device
  for each member, against a link asked of a colleague. *Settled in part by [0828](0828-one-recovery-pushed-or-pulled.md): they wait at
  their workspaces' meeting places, found by a link; whether at each person's too stays open there.*
- How long a server keeps answering for an identity none of whose devices it has heard from: it holds your log and
  your workspaces as long as it holds them now.
- A link from someone in one of your workspaces, at the door, where no server of yours is: joining by it brings your
  log in the workspace's records, but the welcome joins only as an identity. Whether the door takes such a link (the
  workspace copied as no one, then your identity recovered from its records), or the person makes a new identity and
  follows your lost one's place (0738). *Settled by [0828](0828-one-recovery-pushed-or-pulled.md): neither; the link
  names a workspace whose devices wait at its meeting place, and answer the backup key's holder as your servers do.*
- Your settings' store from a server with every computer of yours lost: the meeting point says what the store is taken
  by, but a server device holds its copy in a process that runs only while it is opened (by a passkey of yours, 0709).
  Whether a server keeps a copy of the store apart, as it is (sealed by your settings key, which step 1 seals to your
  backup), to give the recovery key's holder; or whether step 3 asks for a passkey where one is still in hand. *Settled by
  [0830](0830-your-servers-carry-your-settings-sealed.md): the store is sealed, every server of yours carries it, and the
  recovery key alone opens it; with no server, it does not come back (0862).*

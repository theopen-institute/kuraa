# 2a. Map: one person and their devices (from the code alone)

Status: **partial**. Read in full: `pairing-routes.ts`, `account-routes.ts`, `person-routes.ts`, `person-acts.ts`,
`hub-person.ts`, `youStore.ts`, `recovery.ts`, `pairings.ts`, `you-source.ts`, `serverAccount.ts`, and in `peers/`:
`pairing.ts`, `holder.ts`, `person.ts`, `personKeys.ts`, `self.ts`, `revoked.ts`, `returned.ts`, `perDevice.ts`,
`deviceCopies.ts`, `yoursAsk.ts`, `workspaceSecret.ts`, `keyRecords.ts`, `identityActs.ts`; on the page
`PairingCode.vue`, parts of `YourKeys.vue`, `strings/identity.ts` (to line 260).

**Not read** (the session's reads were stopped; see the end): `settingsKeys.ts`, `hub-yours.ts`, `yourWorkspaces.ts`,
`hub.ts` (sign-out, people/away), `peers/join.ts` (`copyFromDevice`), `peers/node.ts` (`handedOn`), `host.ts`/syncing
(`comeBack`), `peers/hearing.ts` (turned away), `peers/identity.ts`, `transfer.ts`, `serverWord.ts`, `backupKey.ts`,
`pair-diagnosis.ts`, `sealing.ts`, `storedKeys.ts`, the server's side of `/auth/api/account/*`, the page's account
panel, welcome, RemoveDeviceDialog and sign-out dialog. Whatever depends on them is marked **(unread)**. Nothing was
run. Record numbers in quotes are the code comments' own claims, unproven.

Paths are relative to the person's folder (the directory of `person.json`; `~/.kuraa/people/<folder>/` per
person.ts:6), written `P/`. The settings store is `P/you/` (youStore.ts:988).

Words: **holder** = the device (or server) that has the identity's secret key. **signing key** = the per-device key
that signs commits (`P/signing.json`). **device key** = a per-workspace-copy key (workspace mapper's). **vouch** = the
identity's signature that a signing key is the person's (`P/vouched.json`, and a `vouch` record in each workspace).

---

## Files and keys of one person on one device

| What | Where | Written by | Atomic? |
|---|---|---|---|
| Identity: name, id, key log (KEL), public key, secret or key-store name | `P/person.json` (+ key-store item `…identity/<pub>`, or `personStore().held` in memory) | person.ts:443 `write`, :464 `createOnlyPerson` | yes: `writeAtomic` (:451); key store set *before* the file (:434) |
| Recovery key | `P/recovery.json` (+ key store), next one `P/recovery.next.json` | person.ts:516, :844, :134 | `createPairOnly`/`writePair` (storedKeys, unread) |
| Recovery marks | `P/recovery-made.json`, `P/recovery-saved.json`, `P/recovery-left.json` | person.ts:510, :753, :850 | `writePrivate` (base/keys, unread) |
| Signing key | `P/signing.json` (+ key store) | made on first read, person.ts:978; replaced holder.ts:107 | `writePair` (unread) |
| Vouch for this device's signing key | `P/vouched.json` | holder.ts:108, :408; person.ts:308, :335 | `writePrivate` |
| Keys this person revoked | `P/revoked.json` | revoked.ts:71 | read–modify–write, serialized in-process only (:48) |
| Box / X-Wing keys, X-Wing statement | `P/box.json`, `P/xwing.json`, `P/xwing-named.json` | boxKey.ts, xwingNamed.ts (unread) | ? |
| Moves made / move seen that was not made here | `P/moves-made.json`, `P/moved-without.json` | holder.ts:154, :385 | `writePrivate` |
| Move to a server begun | `P/move-in.json` | holder.ts:189 | `writePrivate` |
| Server account | `P/account.json` | serverAccount.ts:39 | `writePrivate` |
| Settings store (a git workspace) | `P/you/` (+ git config `kuraa.youperson`, `kuraa.secret`, `kuraa.secretbefore`) | youStore.ts:401, :415; workspaceSecret.ts:199 | git |
| Store being taken from another device | `P/you.taking.json`; store put aside `P/you.replaced-<t>`; lock `P/you.lock` | youStore.ts:901, :928, :472 | `writePrivate` |
| Settings sealing | `P/you-seal.key`, `P/settings-key.json`, `P/settings-key-anew.json`, `P/settings-signed.json`, settings-taken (names from person.ts:1117; youStore.ts:937) | sealing.ts, settingsKeys.ts, settingsTaken.ts (unread) | ? |
| Per workspace: which signing key this copy last used, and its refs then | `<workspace state>/returned.json` | returned.ts:72, :116 | `writePrivate` |

---

## Path 1. The first device

Two ways an identity comes to exist; they share `createPerson`.

**1a. From the page** (`PERSON.create`, person-routes.ts:55)
1. page → host `POST person create {name}`.
2. host: `createPerson` person.ts:498. Refuses if `readPerson` finds one (:500).
3. Two key pairs made in memory: identity `k`, recovery (:501–502). KEL inception event commits to the recovery key and names its backup key (:504).
4. `P/recovery-made.json` written (:510) — before the identity.
5. `createOnlyPerson` (:511 → :464): secret put in the key store (:434) or kept in the file (:430) or in memory only (:437); `P/person.json` created only if absent. Then `vouchOwn` (:467 → :299) writes `P/vouched.json` where the key store keeps the identity; that reads/creates `P/signing.json` and `P/box.json`.
6. Old `P/recovery.json` moved aside (:514); new `P/recovery.json` written (:516). **If that fails, the identity is deleted again** (:518) — in this process only.
7. Backup key's X-Wing statement kept (:522).
8. `personChanged` (person-acts.ts:49 → hub-person.ts:96): each open host's signing key touched; `YouKeeper.personChanged` (youStore.ts:947) → `open` → `openNow` (:384) **founds** `P/you/` (`startHost … init:true`, :401), sets `kuraa.youperson`; `settingsKeys.sync()` (unread); `rootFollowsPerson`; `people.named`.
9. 201 with `hostPerson`.

**1b. By itself** (`Self.ensurePerson`, self.ts:159): any workspace node that syncs and finds no identity calls `createPerson(name)` with git's `user.name` or the device's name, then `personMade()` so the hub opens the settings store. No page, no question.

Network: none. Retry: none needed except step 6.

UI: Settings › You then shows `keptHere`/`recoveryHere` strings (identity.ts:25, :37) from `personInfo` (person.ts:1068), i.e. from the files.

Crash windows:
- after 5, before 6: `person.json` exists, committed to a recovery key that was only in memory. Next start `createPerson` refuses (:500); nothing remakes the recovery key. `recoveryState` says `missing` (:641–642: made-mark matches, saved-mark absent). **Read from code, certain.** The identity can never be recovered by key; only a rotation could fix it and that needs the lost key.
- after key-store set (:434), before file create: an orphan key-store item. Harmless.

---

## Path 2. Adding a device by words

Roles: **N** = new device (shows words), **H** = holder (types them).

1. **N page**: `PairingCode` mounts → `source.start()` (PairingCode.vue:41–55) → `PAIRING.offer {kind:'device'}`.
2. **N host** pairing-routes.ts:129–134: `requestKey` (holder.ts:82): **if `P/person.json` exists here, a brand-new signing key pair is made in memory (`pending:true`); otherwise the device's existing signing key is used** (:84). Request line = signing pub, box pub, device name, X-Wing pub + proof (holder.ts:41).
3. **N host** `offerPairing` (pairing.ts:275): code (4 words), OPAQUE record, swarm — all memory. Waits `ready` up to 60 s (pairing-routes.ts:193). Offer kept in `pairings.offers` (memory, :208). 201 `{id, code, expires}`. Offer stands 10 min (pairing.ts:64), 3 tries (:62).
4. **N page** shows the words; polls `PAIRING.state` every second (PairingCode.vue:25–31).
5. **H page** `addDevice()` (YourKeys.vue:510) → `PERSON.addDevice {line: words}`.
6. **H host** person-routes.ts:61–71: must hold the identity (else 409 for a server account, 428 otherwise). `askByWords` (pairing-routes.ts:31): `redeemPairing` (pairing.ts:425) finds the offer on the DHT (60 s), OPAQUE login, receives the request line. → 202 `{asking, name, key}`; the pending question kept in `pairings.askings` (memory, :74), 2 min (pairing.ts:73).
7. **H page** shows “X asks to be one of your devices” (identity.ts:113); person presses It’s mine → `PERSON.answer {asking, yes:true}` (YourKeys.vue:395; person-routes.ts:114).
8. **H host** `reply` (person-routes.ts:74–80) inside `identityAct` (key-store prompt): `youSource` (youStore.ts:787: settings store id, **its secret**, genesis, branch, all its records, H's key/name/`127.0.0.1:port`, **the seal key**); `vouchFor` signs the statement (person.ts:921); optional X-Wing naming. **H writes nothing to disk about the device it has just vouched for.** Reply sent sealed over the pairing channel (pairing.ts:550). H now waits 20 s for N's last word (:551).
9. **N host** `answer` (pairing-routes.ts:135–156):
   a. `keepVouched` (holder.ts:95): other identity here → `person.json` copied aside, recovery aside (:101–102). Then, in this order: **`P/signing.json` replaced with the pending key (:107)** → `P/vouched.json` (:108) → `P/person.json` public half (:109).
   b. `keepXwingAnswered` (failure only logged, :143).
   c. `keepSealKey(you.seal)` → `P/you-seal.key` (:146; sealing.ts unread).
   d. **returns `{ok:true}` now** (:155). In a detached `void` (:149–154): `comeBack()` if the key was pending (restart every workspace's syncing, awaited first), **then** `youJoin(you)`, then `personChanged`.
10. **N host** sends `last`; offer becomes `paired` on H's `got` or on the connection closing after `last` (pairing.ts:371–377, :389).
11. **H host** gets `last` → sends `got` → `finish` → `personChanged` → answers `PERSON.answer` with `{key,name}`.
12. **H page** `approvedBrowser(key,name)` (YourKeys.vue:413; names the key, unread) and says **“X is one of your devices now.”** (identity.ts:111).
13. **N page** sees `paired` → `paired()` (YourKeys.vue:551) → says `S.person.imported(…)` (string unread).
14. **N host, background**: `YouKeeper.join` (youStore.ts:809) → `joinNow` (:860): waits for `opening`; if the same store is already open → `handedOn` (node.ts:682, unread) and return; else lock, shut, **write `P/you.taking.json` (:901)** (source without seal key and tcp), move the store here aside, `copyFromDevice` (2 min; H and up to 8 other devices named in the records, :908–916). Fail → remove partial copy, back off ×2 up to 15 min (:923–924). Success → mark `copied`, `taken` (:933): delete settings-taken, open, fill in what was aside, delete the taking file.
15. **N**: the list of workspaces is inside the settings file (`readWorkspaces`, youStore.ts:597), sealed with the settings key. How each is then offered and copied is `hub-yours.ts`/`hub-joins.ts` **(unread)**; workspace membership itself is the other mapper's.

What retries what:
- steps 1–13: nothing. All state is in memory on both sides (D below). Either side restarting means: show words again, type again.
- step 14 after the taking file exists: `YouKeeper.start`'s 60 s timer (youStore.ts:314) → `open` → `takeAgain` (:264) → `joinNext`. Survives restarts. `startHere` (:840) lets the person give up.
- step 14 **before** the taking file exists: nothing (see C1).

What the UI says, on what evidence:
- H “is one of your devices now”: on N's `last` — i.e. N wrote its vouch and seal key. Not on N having the settings store, any workspace, or having said its vouch anywhere.
- N “paired/imported”: on its own local writes + `last` sent. Same.
- H “The other device did not finish…” (pairing.ts:489): N's reply-handling threw, **or** took more than 20 s, **or** the link dropped after N finished. In the last two cases N is in and H says it is not.

---

## Path 3. Reconnect…

There is no Reconnect code in the host. On the page it is the same words panel:

1. Banner: `hub.yourSettings.unmet` non-empty → `lost` (YourKeys.vue:540–545). Computed in hub-person.ts:276–290: devices your open workspaces meet and your settings store does not (yourWorkspaces.ts:114, unread).
2. On the holder the banner says “choose Reconnect… there” (identity.ts:147); nothing to press.
3. On a non-holder without an account: **Reconnect…** → `showWords('lost')` (YourKeys.vue:842) → `PairingCode` with the same `person.pairing` source → **Path 2 from step 1, unchanged.**
4. With a server account: **Sign in again…** → `againAtServer` (:584) → Path 4 with `again`.

Differences from a first add, all consequences of state, not of code written for it:
- `P/person.json` exists, so `requestKey` **always makes a new signing key** (holder.ts:84). The device's signing key changes on every Reconnect. Nothing in this path revokes the old one.
- `comeBack()` restarts every workspace with the new key; each workspace's `ReturnedWork.note` (returned.ts:62) records the old key and refs.
- `joinNow` takes the “already this store” branch (youStore.ts:866–870): `handedOn(src.workspace)`; if that says no, the store is copied anew and the old one's settings filled in as *changes of now* (:940, :485).

Server-account variant: `ACCOUNT.signIn` with `again` is refused unless `before.removed || before.xwingUnnamed` (account-routes.ts:106). The unmet banner offers the button when neither need be true (YourKeys.vue:841). Whether the page sends `again:true` there is in the account panel **(unread)** — if it does, the button answers “This device was not removed. There is nothing to sign in to again.” **Suspected.**

---

## Path 4. Signing in through a server

1. page → `ACCOUNT.server` (account-routes.ts:70): server's `/auth/api/info`, key proven (serverAccount.ts:112–139).
2. page → `ACCOUNT.ask {for:'sign-in', hash}` (:81) → server `/ask` → `{id,url,expires}`. Page opens the URL; person approves with passkey there; page gets code → grant `{ask, code, secret}`. (Secret lives in the page only.)
3. page → `ACCOUNT.signIn {server, grant, again?}` (:100).
4. host: `notHeldHere` (:50); `again` gate (:106); `requestKey` (pending key in memory if a person is here).
5. host → server `/signin` with grant + signing/box/X-Wing pubs + name (:109). **Server vouches and (presumably) records the device — server side unread.** Answer: `{vouched, xwing, you, email}`. The grant is spent.
6. host: `keepVouched` (signing.json → vouched.json → person.json), `keepXwingAnswered`, **`P/account.json`** (:117).
7. host: `comeBack()` if pending — **awaited** here (:118).
8. host: `you` given → `void youJoin(you)` (:120) (then as Path 2 step 14); none given → `handYou` (:121): `offerYou` loop, 36 tries × 5 s, memory only (serverAccount.ts:153) — this device offers *its* store to the server; “the server keeps the first”.
9. `personChanged` (awaited), `accountServer()` (unread), answer `{person}`. Page says done (`accountDone`, YourKeys.vue:225).

No seal key travels (server never has it, account-routes.ts:39). The settings key must reach the device by being sealed to its box/X-Wing key in the store (settingsKeys.ts, unread).

Retries: none for 3–9 except the taking file (step 8 → Path 2 step 14).

Other account acts: removal and rename are signed by the server by a grant in a header (`accountAct`, serverAccount.ts:259; person-routes.ts:165, :299). Add a device by words is refused (person-routes.ts:68).

---

## Path 5. Recovery by key

Three doors, one core (`recoverIdentity`, recovery.ts:63):
- Settings › You / remove dialog: `PERSON.recoverPreview` then `PERSON.recover` (person-routes.ts:252, :264).
- A device with nothing: `findByRecoveryKey` then `recoverFound` (hub-person.ts:482, :546) — asks the person's servers or a workspace's meeting place; what they answer is kept in `this.found` (memory, 30 min).
- Signed out with keys deleted: `signInPreview`/`signInAgain` (:631, :655) — log from `people.away` (hub.ts, unread).

Core, in order:
1. `identityAct('recover your identity')`.
2. `recoveryChoice` (unread) → kept / dropped keys.
3. `recoverPerson` (person.ts:814):
   a. `recoveryJudged`: refuses a key already used, unless `recovery-left.json` says this is the same recovery going on (:797).
   b. keys in memory: next recovery key, new identity key `here`; rotation + move events built (:835–838). This device's old signing key is left out of `kept` (:833).
   c. `P/recovery.next.json` (:844) → `P/recovery-made.json` (:845) → `P/recovery-left.json` with the old signing key's revocation, pre-signed (:848–850).
   d. `replace` (:851 → :615): other identity → `person.json` copied aside, recovery aside, `signing.json` forgotten; then `write` `P/person.json` (key store first).
   e. `recoveryRest` (:861): `recovery.next.json` renamed over `recovery.json`; backup X-Wing named; `P/revoked.json` += old signing key; `signing.json` forgotten and made anew; `vouchOwn`; `recovery-left.json` removed.
4. `forgetRevoked(undo)`.
5. `restart()`: `comeBack()` + `personChanged()` (person-acts.ts:84) — or `people.arrived` for sign-in-again (hub-person.ts:668).
6. after the act: `settingsKeyAnew(dropped ∪ besides)` — errors only logged (recovery.ts:83).
7. `void serversTold()` (hub-person.ts:418; missed servers “told the next time you use each”).
8. `accountLeft()` (person-acts.ts:64): server `/remove`; `account.json` deleted **whether or not the server answered** (:74).
9. `spacesReopened(backupsOfLine(line))` over workspaces open now.
`recoverFound` adds: `foundYours` (workspaces offered), `holdBackups` (backup key halves held 30 min in memory, re-tried every 30 s, :586), `leftBehind` (memory, 30 min), `void youJoin(found.you[0])`.

Retries: step 3 is resumable **only if the person enters the same recovery key again** (person.ts:817–820); nothing looks at `recovery-left.json` at start (its only readers are person.ts:171, :303, :319, :797, :817). Steps 4–9 have no record at all.

UI: `PERSON.recover` answers after step 9. Strings: “Save your new recovery key…” (identity.ts:197).

---

## Path 6. Moving an identity

**6a. Device to device.** N shows words (`PAIRING.offer {kind:'move'}`, pairing-routes.ts:157): `moveHere` makes the new identity key **in memory** (holder.ts:257–263). H types (`PERSON.move`, person-routes.ts:92), is asked, then:
1. H `moveOffer` (holder.ts:151): signs its half; **writes `P/moves-made.json` first** (:154); sends reply.
2. N `takeMove` (holder.ts:266): checks; **deletes `P/vouched.json` (:285)**, then writes `P/person.json` with the key (:286). Sends `{event}` as last word.
3. H `movedAway` → `letGo` (holder.ts:291, :399): writes its own `vouched.json` where the key was in hand (:408), `person.json` without the secret (:413), removes the key-store item (:415).
4. H page: `yourSettings.changeYou({identityHolder: key})` (YourKeys.vue:404) — a setting, written by the page, saying who holds it. “Your identity key is on X now.”

If H never gets the last word: H still has its key; N holds the new one. Repaired when H next sees the move in any workspace: `Self.syncPerson`/`followLog` → `adoptLog` → its own move (in `moves-made.json`) → `letGo` (self.ts:219, :302; holder.ts:380). **This is the one path with a durable intent record and an automatic finisher.** `identityHolder` in settings is not repaired by it.

**6b. To a server (move-in)**, account-routes.ts:169: `P/move-in.json` written before the server is asked to finish (:207); finished first on the next press of the same button (:190–199). Not looked at on start.

**6c. Back from a server (move-out)**, account-routes.ts:222: `keysToTakeBack` — identity key and next recovery key **in memory** (:234) → server `/move-out/start` (the comment says the server rotates to the device's next recovery key and signs the move, :218–220, holder.ts:303–307; server unread) → `takeFromServer` (holder.ts:326) writes `recovery.next.json`, made-mark, deletes `vouched.json`, writes `person.json`, takes the next recovery key → server `/move-out/finish` (failure → `leftOnServer`) → `account.json` deleted.

**6d. Stop a move not made here**: `PERSON.stopMove` → `stopMove` (holder.ts:235).

**Retiring / handing over a person**: no code in the files read. `handoverWord` (person.ts:1150) signs a *workspace* handover — the other mapper's.

---

## Path 7. Signing out of a device

Read only as far as `HubPerson`: `keysHere()` (hub-person.ts:463) feeds the dialog (recovery key here only? other devices? credentials not in the store). `letKeysGo()` (:445): `ownRevocation` (identity signs a revocation of *this* device's signing key, person.ts:1123) → `P/revoked.json` → `personChanged` → credentials forgotten → returns `{name,id,revoked,events}` for the hub to keep as `away`. `deleteKeys` (person.ts:1158) removes every file in `KEY_FILES` (:1117) — including `revoked.json`, `vouched.json`, `you-seal.key` — and their key-store items. Who calls these, in what order, and where `away` is stored is `hub.ts` **(unread)**. The page says workspaces “stay on this device, hidden until you sign in again” (identity.ts:251).

Back in: words shown here (Path 2), the server (Path 4), or the recovery key (`signInAgain`, Path 5).

---

## Path 8. Removing a device

`PERSON.revoke {key, elsewhere}` (person-routes.ts:159); the page loops over the device's key and its browsers' keys, one call each (YourKeys.vue:483–491).

Holder case:
1. `identityAct` → `revokeKey` (person.ts:1136): signs; **appends to `P/revoked.json`** (with `lost` if elsewhere).
2. `tellDeviceGone` to an account server (serverAccount.ts:274) — failure logged, never retried.
3. `personChanged`.
4. Each workspace, at its next `syncPerson` (self.ts:258): sees `revoked.json`'s mtime changed (:263–267) and, **only once it holds the workspace** (:282, :327), writes a `revoke-key` record with its tips; that record **carries a new workspace secret** sealed to every other device with a named X-Wing key (keyRecords.ts:227–228; workspaceSecret.ts:116). Hand-off to the workspace map from here.
5. If `elsewhere`: `settingsKeyAnew([key])` (errors logged, person-acts.ts:40) and `handYouAgain` (detached, 12 tries, serverAccount.ts:186).
6. Answer. Page: “X is removed.” / “…Recover your identity key next…” (identity.ts:203, :228).

Server-account case: `accountAct` → server signs → `keepRevoked` (:167–169); no `tellDeviceGone`.

“Lost” differs by: `lost:true` in the record; `HubPerson.lostKey` repeats it in every open workspace once per process (`lostSaid`, memory, hub-person.ts:428); a new settings key; the server handed the store again. “Block and recover” is two calls sequenced by the page (strings identity.ts:192, :195).

Evidence for “removed”: the local append to `revoked.json`. No workspace need have said it, no other device heard it.

The removed device learns it three ways (person.ts:1073): its own `revoked.json`, `about.cut` from workspaces, or a workspace's `mayComeBack` (hub-person.ts:402). It comes back by Path 2/4/5 with a new signing key; work it had not sent is put back by `ReturnedWork` (returned.ts) once a merge has refused it.

---

## Path 9. The settings store

- One git workspace per person, `P/you/`, one member; one process holds it (lock); others read the file (youStore.ts:428).
- **Founded** by `openNow` whenever there is a person, no taking file, and no store (:384–422). So every device that gets an identity without a store source founds its own.
- **Joined** only by `join(src)` — called from the words answer, the server sign-in, `recoverFound`, and a server device's `source()`.
- Writes: `write` (:508) under the store host's `serial`, file written atomically then committed (:188–192); each changed setting signed by this device's signing key.
- Reading: `judged()` (:569) = the file filtered by `take(…)` — only what a key in `mine` signed. `mine` = `yourKeysNow()` (hub-person.ts:302): keys the **open** workspaces and the store know as yours, plus this device's, minus cut and revoked.
- It syncs as any workspace, so its secret is replaced by any revocation that carries one (Path 8 step 4). A device that was out meanwhile holds an old secret; only a fresh `YouSource` from a device that is in (words) or from the server brings the new one.
- Contents that matter here: the workspaces list (`changeWorkspaces`, :603), the settings key's entries (`changeKeys`, :702; `askKeyAnew`, :679), servers, backups, `identityHolder`, `name` (which **renames the identity** to match, hub-person.ts:147).

---

## A. Facts kept twice

| Fact | Kept in | Reconciled by |
|---|---|---|
| **Is this device in?** | its `vouched.json`; its own `revoked.json`; each workspace's `revoke-key` records (`cut`); each workspace's `mayComeBack`; the account server's device list; whether the settings store meets (`unmet`) | `personInfo.removed` ORs three of them (person.ts:1073); nothing makes them agree |
| **Which devices do I have?** | no list. Union of `vouch` records over workspaces **open now** (hub-person.ts:235, :394); minus `revoked.json` here; the store's `keys.boxes`; the server's list | recomputed on each read; a closed workspace's knowledge is absent; the holder records nothing when it adds a device (Path 2 step 8) |
| **Who am I (name, log)?** | `person.json` on each device; `vouched.json` (its own copy of name + log); KEL records in every workspace; settings `name`; server account | `adoptLog` (log), `nameIdentity` (name), `vouchOwn` re-vouch on rename; `vouched.json`'s log copy only when re-vouched |
| **Who holds the identity key?** | `person.json` secret / `keyStore` name; the key-store item; `personStore().held`; settings `identityHolder` (written by the page, YourKeys.vue:404); `account.json`; the KEL's current key | `adoptLog`/`letGo` for the key; `identityKey` forgets a key-store name that is gone (person.ts:273); `identityHolder` by nothing (the page has a string for the disagreement, identity.ts:34) |
| **This device's signing key** | `signing.json` (+ key store); `vouched.json` (for which key); `signs` record per workspace; `returned.json` per workspace | `vouchedHere` returns null when they differ (person.ts:952); `syncPerson` re-says |
| **The settings store's secret** | `P/you/` git config; `you.taking.json`; the server's kept copy; each device's copy; the `YouSource` in flight | `applySecret`/`handed` between devices that still meet; `handYouAgain` to the server only after a *lost* removal (person-routes.ts:187) |
| **Settings key** | `you-seal.key`, `settings-key*.json`, entries in the store file | settingsKeys.ts (unread) |
| **Recovery key state** | `recovery.json`, `recovery.next.json`, three mark files, key store, KEL `next` | `recoveryHereAt` (person.ts:649), `recoveryState` (:630) |
| **Workspace secret (per workspace)** | git config; the sealed copy in the counted record; `WorkspaceSecret.drawn` (memory, workspaceSecret.ts:106) | `applySecret`; hand-over on meeting |
| **Server account** | `account.json`; the server; “among your servers” | `keptAddress`; `accountLeft` deletes the file even if the server was not told |

## B. Paths that differ without visible reason

1. **When the new device answers.** Words: answers before `comeBack`/`youJoin` (pairing-routes.ts:148–155). Server: awaits `comeBack` and `personChanged`, then answers (account-routes.ts:118–125). Same job.
2. **Seal key.** Words carry it (pairing-routes.ts:146); server sign-in and recovery do not.
3. **Signing key on the way in.** Device with no identity: keeps its key. Device with an identity (re-add, Reconnect, sign in again): new key, old one never revoked (holder.ts:84). Recovery: new key, old one revoked first (person.ts:848, :870).
4. **“Are you allowed to come back?”** Server path has a gate (`again`, account-routes.ts:106); words path has none — first add, re-add after removal and Reconnect are indistinguishable to the code.
5. **Durable intent.** Move to a device: `moves-made.json` + automatic finish. Move to a server: `move-in.json`, finished only on a second press. Recovery: `recovery-left.json`, finished only on re-entering the key. Add a device, sign in, move-out, removal's follow-ups: none.
6. **Where the settings source comes from.** Words: the holder's live store. Server: whatever the first device offered (“keeps the first”), refreshed only after a lost removal. Recovery: `found.you[0]` at one door, nothing at the other two.
7. **Removal.** Holder signs locally and tells the server; with an account the server signs and nothing tells anyone else; a server device asks “your computers” for a new settings key unsigned (youStore.ts:679).
8. **First identity.** Asked for by name on the page, or made silently from git's `user.name` by any syncing node (self.ts:159).
9. **Three recovery doors** differ in what restarts (`comeBack` vs `people.arrived`), whether backup keys are held, whether the settings store is fetched.

## C. Crash windows

| # | Between | State left | Resumed by | Confidence |
|---|---|---|---|---|
| C1 | N answers `{ok:true}` (pairing-routes.ts:155) … `you.taking.json` written (youStore.ts:901). In between: `comeBack()` over every workspace, then `joinNow` waiting on `opening` and the lock. | N: vouched, seal key kept, **settings source only in memory**. H: said “added”. Next start N founds its own store (first time) or reopens the old one with the old secret (Reconnect). The two never meet. | nothing; words again (and a new signing key again) | read from code, certain |
| C2 | Same on the server path: `/signin` answered … taking file (account-routes.ts:109–120) | as C1; grant spent | sign in afresh | certain |
| C3 | `keepVouched`: `signing.json` replaced (holder.ts:107) … `vouched.json` (:108) | new signing key, vouch file for the old key (reads as none), old key gone from disk | words again | certain; narrow |
| C4 | Server `/signin` done … `signing.json` written | server has vouched a key whose secret was only in memory | nothing | certain here; server half unread |
| C5 | `createPerson`: `person.json` … `recovery.json` (person.ts:511–516) | identity committed to a recovery key nobody holds | nothing | certain |
| C6 | Move-out: `/move-out/start` answered … `takeFromServer` writes (account-routes.ts:235–238) | identity rotated to a recovery key that was only in memory; move half-signed | nothing | certain here; that the server persists the rotation at `start` is the comments' claim |
| C7 | Recovery: `replace` (person.ts:851) … end of `recoveryRest` | new identity held; device still signs with a key the rotation dropped; `recovery-left.json` waits | only the same recovery key typed again | certain |
| C8 | Recovery: after `recoverPerson` … `settingsKeyAnew`, `accountLeft`, `spacesReopened` (recovery.ts:83–88) | dropped devices still hold the settings key; account not deleted; spaces not reopened; the list of dropped keys is gone | nothing | certain |
| C9 | `recoverFound` then the app stops within 30 min | backup halves, `leftBehind`, `found` gone (hub-person.ts:474–476, :609) | nothing; the old recovery key is now “already used” | certain it is lost; consequence suspected |
| C10 | H: reply sent … `last` received, more than 20 s (pairing.ts:551) or link lost | N is in; H says “did not finish” | none needed on disk; the two screens disagree | certain |
| C11 | Move: N `vouched.json` deleted (holder.ts:285) … `person.json` written (:286) | N has neither vouch nor key | nothing | certain; narrow |
| C12 | Removal: `revoked.json` written … each workspace's record | “removed” said; no workspace has said it | `syncPerson` when each workspace next syncs and holds — durable | certain; this one is sound |
| C13 | Removal, lost: after `revoked.json` … `settingsKeyAnew` / `handYouAgain` | settings key and the server's copy unchanged | nothing | certain |
| C14 | Removal with account: server signed … `keepRevoked` | revocation exists only on the server | nothing here | suspected |
| C15 | A removal made by a device with no named X-Wing key: record written … secret kept; secret only in `drawn` | the remover cannot open the secret it made | another device handing it over | certain (workspaceSecret.ts:106, :173); workspace mapper's |
| C16 | Sign-out: `revoked.json` … every workspace having passed it on, then `deleteKeys` removes `revoked.json` | depends on `away` (unread) | ? | suspected |

## D. In memory only, needed later

- `Pairings.offers`, `Pairings.askings` (pairings.ts:17–19); the offer's code, OPAQUE record, swarm, `answered` count (pairing.ts:278–288); swarms made ahead (:198).
- The pending signing key (holder.ts:84) and the move key (holder.ts:262) until the answer comes; `keysToTakeBack` (holder.ts:310).
- The `YouSource` from the answer until `you.taking.json` (C1).
- The detached block after the words answer (pairing-routes.ts:149); `offerYou`'s loop (serverAccount.ts:153); `handYouAgain`.
- `YouKeeper.failed`, `notBefore`, `awaited`, `joining` (youStore.ts:137–150) — back-off restarts from zero.
- `HubPerson.found`, `held`, `leftBehind`, `lostSaid` (hub-person.ts:428, :474, :476, :609).
- `WorkspaceSecret.drawn`, `lackingSaid` (workspaceSecret.ts:106–108).
- `personStore().held` — the identity key itself where there is no key store (person.ts:437).
- `Self.saidFor`, `personRead` (self.ts:130–132); `IdentityActs` (identityActs.ts:67–77); `revoking` turns (revoked.ts:48).
- The page: the grant's secret; `asking`; `words`/`wordsFrom`; closing the sub-panel answers “no” to a pending ask (YourKeys.vue:255–257) and unmounting `PairingCode` cancels a waiting offer (PairingCode.vue:56–59).

## E. Node and Bare

Only one difference was seen in the files read: OPAQUE is WebAssembly, which the iPhone's host cannot run, so its steps run **in the app's page** (pairing.ts:29–31; hub-person.ts:225–227; `opaque` option). On a phone, therefore, an offer can answer a login only while the page is alive and running; each exchange has 20 s (pairing.ts:68). The answer itself (`keepVouched` …) runs in the host.

The search for runtime checks and stream close/end/destroy handling on these paths was **not done** (reads were stopped). `pair-diagnosis.ts`, `transfer.ts`, `link.ts`, `nodeTransport.ts` are unread.

---

## Why this is partial

A search of the page's sources was refused by the person, and a retry was blocked by the permission system; no further reads were made after that. Still owed: the unread files listed at the top, list E, the sign-out path's order in `hub.ts`, how the workspaces list becomes copies on a new device, and the page's wording at each step outside `YourKeys.vue`/`PairingCode.vue`.

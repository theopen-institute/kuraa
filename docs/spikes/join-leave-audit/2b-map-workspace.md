# 2b. Map: a workspace and who is in it (from the code alone)

Read from the code at `worktree-join-leave-audit` (e30ec1f82). Nothing was run. No decision record, wiki page, memory
note or earlier audit was read; comments citing record numbers are quoted as comments, not as facts.
"Certain" = the cited lines say it. "Suspected" = inferred from several places, not executed.

Prefixes: `P/` = `core/host/src/peers/`, `H/` = `core/host/src/`, `C/` = `core/client/src/`.
"State dir" = `<workspace git dir>/kuraa/` (the git dir is beside the folder since history was moved out of it; the code
calls it `.git/kuraa`). "Config" = that git dir's `config` file, `[kuraa]` section.

Hand-offs (mapped by someone else): pairing a person's own devices by words, Reconnect, the settings store ("your
settings", `holder.ts`, `person.ts`, `pairing.ts`), server sign-in and accounts. Where a workspace path crosses into
them it is marked **→ hand-off**.

Parts: **I** ways in (founding, link, second device, server) · **II** the policy log and its writer · **III** removal,
return and keys · **IV** the lists A–F, merged.

---

# Part I. Ways in

## I.0 What names a device, and where each thing lives

| Thing | Made by | Lives | Notes |
|---|---|---|---|
| Workspace id (`kuraa.workspace`) | founder (`P/config.ts:146-150`) | config, each copy; settings entry (→ hand-off); every link | a **new random id is drawn whenever a copy starts with no id+secret** (`P/node.ts:557-561`, `P/peers.ts:566` always passes `found = true`) |
| Workspace secret (`kuraa.secret`) | founder; then every remover (III.h) | config (0600), `secretbefore`, settings entry, lockboxes in removal records, memory | written as a separate config write after the id (`config.ts:185-190`) |
| Genesis pin (`kuraa.genesis`) | founder / link / tidy / claim | config | a different pin in a link is read as "a claim of ownership" (`P/members.ts:906-912`, `H/hub-joins.ts:214`) |
| **Device key** | first asked for in a state dir (`config.ts:231`) | `device.json` in the state dir or the person's key store; servers keep one per workspace apart from the folder (`deviceKeyFor`, `H/hub-types.ts:191`) | **one per copy (folder)**. A join or copy into a new folder is a new device. Firewall, `held`, `removedKeys`, links, remotes, hints all key on it |
| **Signing key** | per person per computer (→ hand-off) | beside the person file | what `join`/`admit`/`drop`/`revoke-key` name; shared by every copy on the computer |
| `signs` / `vouch` records | `syncPerson` at each start (`P/node.ts:569-570`) | `records.json` | bind device key → signing key → person |
| Link (`kuraa-invite:`) | `Inviting.createLink` (`P/inviting.ts:122-178`) | the text itself; `links.json` on the maker only; a `link` record (topic, expiry) in `records.json` everywhere | carries: workspace id, own topic, issuer device key+name, id, expiry, once, issuer's signature, grant (group, role, genesis, granter signing key, link public key, granter's signature), maker's `HEAD` tip, link secret key, `secretHash`, optional history key, hints |
| Joined link (`joinedLink`) | joiner, at the end of a join (`P/join.ts:303, 399`) | config | shown in later hellos to members that do not know this device (`P/hellos.ts:144, 199`) |
| Held-back devices | joiner (`P/nodeMembership.ts:198-203`) | config (`config.ts:281-297`) | see I.2 step 9 |
| `letIn` (let in a moment ago) | admitter (`P/admission.ts:54, 93`) | **memory**, 10 min | lets a joiner reconnect before its join record arrives |

## I.1 Founding a workspace

1. **Page → host.** Add workspace, kind `new` → `HUB_WORKSPACES.add` (`H/hub-routes.ts:724-738`) → `Hub.create` (`H/hub.ts:1257-1268`) → `createNow` (folder, git repository, list entry; not read line by line). Status `making`.
2. **Host.** Only where "your settings" are kept here: `h.peersForInvites()` (`hub.ts:1297-1305`; `H/syncing.ts:215-222`) → `Peers.start` (`P/peers.ts:560-566`) → `node.start(true)`. A failure is logged only (`hub.ts:1304`); the workspace is returned as made.
3. **Founder — id and secret.** `identity.found()` (`P/node.ts:561` → `config.ts:146-150, 185-195`): config `kuraa.workspace`, then `kuraa.secret`, each its own config write. `workspace()` is null until both are there.
4. **Founder — device key** (`node.ts:562`).
5. **Founder — whose device** (`node.ts:569-570`): `ensurePerson`, `syncPerson` → `signs`/`vouch` in `records.json` (→ hand-off).
6. **Founder — genesis.** Only on this same run: `if (!ws && found && !joinAs) ensureGenesis(true)` (`node.ts:574`) → a `policy` record `{t:'genesis', state: firstState(person) + sealed true|false}` signed with the signing key, stored (whole-file rewrite), then `setPin` → config `kuraa.genesis` (`P/policyMaking.ts:357-371`). No person: returns silently (`P/self.ts:175-176`). Any error: logged, swallowed (`self.ts:177-181`).
7. **Founder — writer.** `orderChanged()` (`node.ts:591`) → the 1–2.5 s memory timer → first checkpoint, appointing this device, because this key signed the pinned genesis (`P/checkpointing.ts:231`). So the founder's device is the first "primary device", by no one's choice.
8. **Founder — transport** starts; `yours.note()` writes the settings entry (id, secret, genesis, branch, records) for the person's other devices (`hub.ts:1302`; → hand-off).
9. **Optional — servers ticked:** `giveToServer` each (I.4). Each failure is returned beside the workspace, which is made anyway (`hub.ts:1308-1318`).

**Retries.** Step 3 half done (id, no secret): next start draws a new id and secret — harmless, nothing was shared. **Step 6 not reached, or failed, after step 3:** at the next start `ws` exists, so the condition at `node.ts:574` is false, and nothing else calls `ensureGenesis` (callers: `node.ts:574`, `cli.ts:82` only). The workspace has an id and secret and **no policy, for good**: no owner, no writer, `policy.founded` false, so `refuseGrant`/`refuseLetIn` return null (`inviting.ts:189, 217`) and links carry no grant. **[certain from code]** Step 6 record stored, pin not set: same outcome, with an unpinned genesis record left in `records.json`.

**UI.** `making` → `syncing` → `server <name>` (`C/AddWorkspaceDialog.vue:103-121`). The dialog closes on the route's 201. Nothing in it reflects whether a genesis was written, whether syncing started, or whether a server finished joining (only "refused"/"not reached" within the first seconds, I.4).

## I.2 Joining by a link (a person not yet in)

**Making the link (existing member, an admin of the group):** `Members.inviteLink` (`P/members.ts:217-249`) → `createLink` (`inviting.ts:122-178`):
- checks policy (admin of group; owner for admin/server links; admin and server links are for one);
- draws a link key pair, signs the grant with the signing key, signs the link with the device key, including the maker's `HEAD` tip and `secretHash`;
- appends to `links.json` (maker only) and makes a `link` record (topic, expiry) — gossiped, so every member announces the link's topic (`inviting.ts:341-382`; at most 32 live, 8 per maker);
- sealed workspace: `historyKeyed` seals the everyone-space key to a fresh X-Wing key whose seed rides in the link (`members.ts:256-262`); skipped silently where this device cannot seal it;
- `membersChanged()` (fire and forget to peers).
- A link is bound to the genesis at the time it was made. A tidy (new genesis) kills every unused link (II.3).

**Joining.** Sides: J = joiner, A = admitting member's device, M = other members.

1. **Page → J host.** Add workspace, kind `join` → `HubJoins.join` (`H/hub-joins.ts:155-330`). Status `waiting` (queue), then:
   - link decoded; one join per workspace at a time (`:195`, memory set);
   - if a copy of this workspace is here and **the link's genesis ≠ this copy's pin** → 409 `FoundedAgainHere` ("This link is for a claim of ownership… Your copy here can join it", `:214-217`); with `goOn` → `goOnIn` (II.4);
   - if a copy is here and in → `joinInPlace` (I.3b);
   - else a new id and folder are reserved (memory) under the hub's root.
2. **J — folder and repository** (`P/join.ts:157-173`): `mkdir`, must be empty, `git init`, git dir moved beside the folder (`apart`). A person's device: **new device key** for this folder. A server: the device key it keeps for this workspace, plus a `.joining-<id>` mark beside the folder (`hub-joins.ts:34-40`).
3. **J — before anyone is met** (`join.ts:196-199`): `setPin(link.grant.genesis)`, device name, the link's maker added as a git remote. A joining `PeerNode` starts (`joining: true`, `ticket`, `joinAs` = id + link topic + maker's key + TCP hints): `ensurePerson`/`syncPerson` run but there is no secret yet; no genesis is written.
4. **J — looking.** Joins the link's topic, dials the maker and hinted servers/relays. Status `looking` / `letting-in` is `node.links.size ? 'letting-in' : 'looking'` (`join.ts:293`) — "Found one. Connecting…" means only that some connection exists. Overall limit 120 s (`:223`).
5. **J → A: hello** with the link (without its secret half), `signer` (J's signing key), `linkProof` (link key signs the signing key), `holderProof` (binds to J's device key) (`P/hellos.ts:136-176`).
6. **A — judging** (`P/hearing.ts:306-340` → `Admission.byLink`, `P/admission.ts:113-123`), one at a time per device:
   - `checkByLink`: link signed by a member device, not expired, not revoked/used (`checkLink`, `P/invite.ts:355-362`), grant valid under the policy (`refuseGrant`, `inviting.ts:186-205`); a server admits only one-person links; **only a device of someone who could have made the link admits** (`refuseLetIn`, `inviting.ts:213-223`), others answer `NOT_MINE_TO_LET_IN` and the joiner waits on; proofs; connection still open.
   - **`admit` policy op** `{t:'admit', link, key: signer}` signed by A, stored in A's `records.json` (`admission.ts:156-163`). If it cannot be stored: bye `LET_IN_AGAIN`, nothing used.
   - **one-person link used up:** `revoke-link` record, name `used` (`admission.ts:166`; `inviting.ts:325-327`). Failure logged only.
   - `Admission.admit` (`:90-104`): git remote for J's device key (config), `letIn` map entry for 10 min (memory).
   - `refresh`, then **welcome sent** (`P/welcomes.ts:118-125`): members list, branch, **the workspace secret in plain**, all records in parts. `link.send` — no acknowledgement.
   - `membersChanged(link)` not awaited (`hearing.ts:430`).
   - From here the link is spent and J's signing key is admitted, whether or not J ever hears.
7. **J — welcome taken** (`welcomes.ts:136-244`), in order:
   a. A not the maker: its records must show it is in and must hold this link's `link` record, else its link is closed silently and J waits on.
   b. A added as a remote (config). If A is neither the maker nor a server: **A is held back** (`holdBack` → config) — J gives A nothing of its own until a *third* device shows the same records digest (`P/nodeMembership.ts:210-232`).
   c. Secret checked against the last counted removal in the records sent, or the link's `secretHash` for a server (`P/workspaceSecret.ts:230-236`); then `adopt` → config `kuraa.workspace`, `kuraa.secret` (`welcomes.ts:208`).
   d. `retopic`, `syncPerson` → `signs`/`vouch` for the new device key (`:210-213`).
   e. `takeRecords` → `records.json` (one write for the batch).
   f. **`join` policy op** (`inviting.ts:229-243`) signed with J's signing key, stored in J's `records.json`. `NOT_SAID_YET` → kept in memory (`waiting`) and retried after the next `syncPerson` (`welcomes.ts:72-83`). **Any other failure: logged, and the join goes on as if it were made** (`:224-228`).
   g. If J's device is out even so → `out` → the join fails with the reason.
   h. `joinedIn = true` (memory); `membersChanged()` not awaited (`:242`) — this is what carries J's `signs`, `vouch` and `join` to A.
8. **J — first copy** (`join.ts:308-398`): from the first admitter, else another that let it in, else any member connected; each tried once, 20 s wait, failures once more. A member's copy is judged by the gate and must contain the link's `tip`; a server's too. Refused → join fails. **No copy at all → the join still succeeds empty** (`:376-394`): `HEAD` written, a marker file in the state dir (`awaitHistory`) stops anything being written until history comes.
9. **J — checkout, `setJoinedLink`** (config) (`:396-399`).
10. **J hub — listed** (`hub-joins.ts:294-314`): `add` to the workspace list (the durable "this device holds it"), host opened with the same node (`becomeMember`, `P/node.ts:795-839`: options swapped, members dialled, `membersChanged`, waiting hellos re-heard). On a list failure everything is removed again (`:303-311`).
11. **M — everyone else** learns by gossip: `admit` (from A), `join` + `signs` + `vouch` (from J). J counts as in on each device once it holds both, in an order where the admit precedes the join. Settled only when the writer checkpoints them (II.3).
12. **Sealed workspace:** J reads the everyone-space at once only if the link carried a history key; every other space waits for a reader's device to be online after J's X-Wing statement is on record (III.i).

**When does J count as in?** Four different moments: A's `admit` stored (link spent); J's `join` stored locally; each member holding both; the writer placing them. The app says "Opening it…" at step 10, on the evidence of a local folder and list entry only.

**What retries, if J stops:**
- **In the same process** (connection lost, phone briefly backgrounded): reconnect; A's 10-minute `letIn` memory welcomes it again (`hearing.ts:409-416`); the 120 s limit still runs.
- **Process gone after step 6, before step 10** (app killed, phone suspended and reaped, crash, during a first copy that can take minutes): nothing resumes it. On a person's device the half-made folder stays under the hub's root, unlisted, unmarked (the `rm` at `hub-joins.ts:291` is in a `catch`; only servers have the `.joining-` mark and start-up sweep, `core/server/src/hub-server.ts:110-135`). A retry is a **new folder and a new device key**, so A does not know it: not a member, no secret, not in `letIn` → `byLink` → `checkLink` → **"the link was used, or revoked"** for a one-person link (`invite.ts:360`). `Admission.again` (which honours an earlier admit) is reached only for a device already known as a member (`hearing.ts:328, 392-403`), which the new device key is not. **[certain from code]** If step 7f–h had got out, the person is in the workspace with a device (the dead copy's key) that will never sync, and their real device cannot get in by that link. **[suspected, not run]**
- A server's retry keeps its device key, so `inAlready` → `again` → welcomed again (`hearing.ts:383-403`); but nothing on the server stores the link to retry with (I.4).
- **A stops** after `admit`, before the welcome leaves: link spent (one-person); J waits its 120 s then "Could not join…"; same dead end.
- **Step 7f failed quietly:** J has the workspace, secret and files; no `join` op exists anywhere; nothing remakes it after a restart (`waiting` is memory, `welcomed` returns at once when not joining, `:137`). Others turn J away once A's 10 minutes pass. **[certain that nothing retries; how often it fails unknown]**

**UI at each step** (`C/strings/workspaces.ts:42-52`, `C/AddWorkspaceDialog.vue:103-136`): "Getting the invite link from the other computer…" (pairing words) → "Waiting for another workspace to be added…" → looking text → "Found one. Connecting…" (any connection) → "Copying the workspace from X… n%" (git's own progress) → "Opening it…". After 20 s looking: `stillLooking`. Failures (`join.ts:217-223, 253-258, 268`): "Could not join. The device letting you in could not finish just now…", "…No device that can let you in was online…", "…This workspace's server needs a link made for you alone…", "Could not join: <the admitter's reason>" (after an 8 s grace for another device), or the network diagnosis. The inviter's side shows nothing at admission; the person appears in People when the join record is held.

## I.3 A person's second device getting into a workspace they are already in

### I.3a From "your workspaces" (no link) — `HubYours.openYours` (`H/hub-yours.ts:387-441`) → `copyFromDevice` (`P/join.ts:616-759`)

Precondition (→ hand-off): the device is paired into the person's settings store, which lists each workspace with **its id, secret, genesis, branch and all its records**, rewritten by each holder "as a workspace opens, as the store changes, and every few minutes" (`H/yourWorkspaces.ts:1-23`).

1. **Page → host:** `HUB_YOURS.open` → `openYours` → `copyHere` (`hub-joins.ts:430-502`): id/folder reserved in memory, listed as "opening".
2. **New device:** folder, `git init`, git dir apart, **new device key** (`join.ts:619-631`).
3. **New device, from the settings entry, before meeting anyone:** `adopt({id, secret})`, `setPin(genesis)`, candidates added as remotes, `takeRecords(records)`, TCP hints file (`:641-669`). Node started with `copying: true`; `syncPerson` makes `signs`/`vouch` for the new device key.
4. **New device → holder:** hello with `belongs` (proof of the secret from the entry); the holder does not know the device key, so it says so; the new device sends a second hello with `proof` (its `signs`/`vouch`…) (`hellos.ts:214-218`).
5. **Holder:** `shownIn` (`hearing.ts:360-380`) — **only if `belongs` held**, i.e. the entry's secret is the holder's current one. `proven` (`P/identity.ts:423-442`): the records must put the device in as its person's. Taken → member → `letIn`. No `admit`, no `join`, no link: **the device is in because the person is.**
6. **New device:** `accepted` event → `fetch` (retried each second, ≤30 tries, 120 s) → checkout, or, from a sealed workspace's server, empty + `awaitHistory` marker (`join.ts:713-753`).
7. **Hub:** listed, opened; `becomeMember` with `awaitRecordsOf` (a copy writes no checkpoint for up to 60 s, or until it holds what its source holds; memory timer, `nodeMembership.ts:316-339`).
8. **Fallbacks, in order:** the person's other computers (short wait if a server or backup exists) → the workspace's servers (`servers:` mode; sealed only if no backup) → the personal git backup (`copyFromBackup`, `join.ts:807-849`; no peer is met at all; the device proves itself to peers later, on first contact). Between attempts the folder is removed and remade (`hub-yours.ts:398-403`).
9. **Sealed spaces / sealed workspace:** the new device's X-Wing statement must reach a reader's device, which must be online to seal the space keys to it (III.i). Until then history "waits".

**What can leave it neither in nor out:**
- The entry's secret is stale (a removal rotated it and no holder has rewritten the entry yet, or the holder was itself "behind", `yourWorkspaces.ts:56, 371-372`): `belongs` fails → the holder never weighs the proof → bye "not in this workspace" → "Could not copy the workspace: …", or with several candidates a 120 s "Could not reach …" (`join.ts:689, 699-705`). **[certain mechanics]**
- The entry's records are from before a tidy: the pin is old; the copy must walk forward by `goOnIfBegun`; where it cannot verify the new genesis it is `missed` → "ask for a new invitation link" (II.3).
- Process gone mid-copy: unlisted folder left behind (no mark on a person's device); `signs`/`vouch` for the dead device key may already be on the holder (sent as proof) → a device in People that never appears again. Retry = another device key. **[certain that the key is per folder; the ghost entry suspected]**

**UI:** "Finding your other device…" → "Connecting…" → "Downloading n%…" / "Downloading X from the server S, as D is not on…" (`C/strings/workspaces.ts:130-132, 194-195`). Done = folder listed and opened.

### I.3b "Device in already, let in by a link" — `joinInPlace` (`H/syncing.ts:175-195`)

A device already in opens a link for the same workspace (same genesis), e.g. a link into a group.
1. Hub: copy here and not out → `inPlace` (`hub-joins.ts:223-226`); refused if syncing is off there.
2. Host: **closes the workspace's syncing** (`peers.close()`), runs `joinWorkspace({inPlace: true})` in the same folder with a fresh joining node (same device key).
3. Admitter: the device is a member, shows a link and no secret proof → `inAlready` → `Admission.again` (`admission.ts:133-147`): already admitted for this signer and no join counted since → nothing new; else check, `admit`, use up. Then a welcome.
4. Joiner: welcome → `join` op; nothing copied; `setJoinedLink`.
5. `finally`: syncing started again, whatever happened.
Failure: nobody who may admit online within 120 s → error; syncing restarts; nothing changed. The workspace is offline for the duration.

### I.3c A link whose genesis differs — read as a claim

Any link for a workspace held here whose grant names another genesis is offered as "a claim of ownership… Move your copy over?" (`members.ts:906-912`; `hub-joins.ts:214-217`; `C/strings/workspaces.ts:33-35`). A tidy also changes the genesis (II.3 step 7). So a link made before a tidy, opened on a device that has followed it — or a current link opened on a device that has not — takes this path. Accepting runs `goOnIn` (`syncing.ts:137-167`): `joined` record → **`leave()` (the person revokes themself from the workspace)** → close → `leaveFor` (policy records dropped, **secret unset**, pin = the link's genesis) → `joinWorkspace(inPlace)` → `finally` start again. If no device lets it in within 120 s (certain for a pre-tidy link, which every device refuses as "for another history"), `finally` calls `start` → `Peers.start` → `node.start(true)` with no secret on file → **`found()` draws a new workspace id and secret for this folder** (`node.ts:557-561`). The copy is now out of its workspace, under a new id, pinned to a genesis it does not hold. **[certain from reading the path; not run. Whether the page ever shows the prompt for a non-claim link depends on `claimOf`, not read]**

## I.4 Adding a server to a workspace; removing one

Precondition (→ hand-off): the server is one of "your servers" (paired once by words; listed in the settings store).

1. **Page → host:** add to server (or ticked at creation) → `HubServers.giveToServer` (`H/hub-servers.ts:102-123`).
2. **Owner's device:** `inviteLink({hours: 168, once: true, role: 'server'})` → `createLink`: owner only, group = workspace, grant `reads: 'all'`; `links.json` entry flagged `server`; `link` record.
3. **Owner's device → server:** `servers.give` → `askServer` (`P/serverAdd.ts:347-395`) over a DHT Noise connection to the server's fixed key: `{t:'add', link, by, as: identity proof}`; 20 s limit. **On any error the link is revoked at once** (`hub-servers.ts:120`) — also when the request arrived and only the answer was lost.
4. **Server:** `Paired.answered` (`core/server/src/paired.ts:295-345`): identity checked against its people (owner/admin role, or an account whose key granted the link); quotas; then `this.o.join(link)` is **started and raced against 4 s** (`QUICK_MS`, `:119, 338-344`): failed within 4 s → "refused: <why>"; else **`{t:'joining'}` is answered while the join is still running**; a later failure is written to the server's log only.
5. **Server — the join itself** is I.2 with differences: no person (it signs with its own key); the device key is kept per workspace outside the folder (same device on retry); `.joining-<id>` mark; first copy allowed up to 64 GiB; it must be admitted by a device **of the owner** (`refuseLetIn`: `policy.isOwner`), so an owner's device must be online for the whole 120 s window; its `join` op carries `reads: 'all'`.
6. **Sealed workspace:** the server is a carrier: it holds sealed packs/refs and X-Wing lockboxes, reads nothing (`nodeMembership.ts:292-294`).
7. **Owner's page:** status `server <name>`, after 5 s "Your server is copying the workspace." (`AddWorkspaceDialog.vue:128-130`). Success shown = the server answered `joining`. Whether it holds the workspace is later read from the policy (`workspacesForServer`, `hub-servers.ts:130-148`: `info.servers.some(key)`), i.e. from the join op, not from the server having a copy.

**Retries.** The server keeps no record of a pending add: the link exists only in the request and in the running join. Server restarted mid-join → the start-up sweep removes the marked folder (`hub-server.ts:122-131`); nothing joins again; the one-person link may already be spent; the owner sees "joining" and, if the `join` op got out, a server listed under People that holds nothing. The owner must add it again (a new link; the server's kept device key makes that an `inAlready` re-admission). **[certain steps; outcome suspected]**

**A server joining again after being taken out** (`hub-joins.ts:233-247`): the old copy's folder is **deleted** (`rm`), the device key forgotten if that device is out, and it joins as a new device.

**Removing a server:** III.d. Differences from adding: adding needs the server reachable and an owner's device online; removing is a policy op the server learns by gossip, or never (it is firewalled from then on; a server offline at the time is simply refused before hello and keeps its copy).

## I.5 Leaving, in one table

| What the person does | What happens in the workspace | Cite |
|---|---|---|
| "Leave this workspace…" | the **person** (all devices) is revoked by their own policy op; nothing deleted; this node closes only when it next takes a record or restarts; delivery not waited for | III.g, III.C3 |
| Remove workspace from this device (keep or trash the folder) | writer term ended if held; settings entry updated (`yours.removed`); **no record in the workspace**: the device stays a member there for good | `H/hub.ts:1494-1513` |
| Claim ownership / move to a claim | self-revoke, then fork or join in place | II.4 |
| Sign out of the device | → hand-off (person-level); per workspace it arrives as a `revoke-key` of this computer's signing key | III.a2 |

---

# Part II. The policy log and its writer

Three names in the brief do not match the code:
- `P/leadership.ts` is not about the policy writer. It is the lead of a live editing room session (leadership.ts:1-8). **[certain]**
- `P/policyWaiting.ts` is not a queue of ops waiting for the writer. It tracks incoming git work held back for policy ops this device lacks (policyWaiting.ts:1-3). **[certain]**
- There is no "waiting ops" store at all. A non-writer's op takes effect at once, unsettled (see II.2).

## II.1 What the policy log is

**Record kinds.** All are `MemberRecord`s (P/records.ts:52-163).
- Log entries: `policy`, `key-event`, `vouch` (only with a `box` key), `revoke-key` (P/log.ts:19, 26). **[certain]**
- The policy is read from those plus `signs` (P/policyOrder.ts:13) and `checkpoint` (P/intake.ts:21). **[certain]**
- Policy op types: genesis, grant, revoke, join, space, perm, owner, drop, cutoff, unlink, admit, publish, unpublish, sealed, owner-reads, sealed-refs, private-sealed (P/policyOps.ts:31-107), plus old forms `start` and old `genesis` (policyOps.ts:116-118). **[certain]**
- Side records outside the log: `ack`, `link`, `revoke-link`, `continues`, `founded`, `joined` (records.ts:52). **[certain]**

**On disk**, in the state dir:

| Fact | Where | Cite |
|---|---|---|
| Every record, one JSON array | `records.json` | P/recordStore.ts:1, 21 |
| Pinned genesis | config `kuraa.genesis` | P/config.ts:239-245 |
| Handover followed pre-1013 (transition) | config `kuraa.handover` | P/identity.ts:890, 1028 |
| Beginnings gone on from, and ops lost at each | `beginnings.json` | identity.ts:1065, 1290 |
| Records dropped at a tidy; "Nothing reads it" | `logs-before/<genesis>.json` | identity.ts:84, 1313-1345 |
| Marker: log from before protocol 34 | `log-from-before` | identity.ts:87, 973 |
| Devices met since protocol 34 | `met-since.json` | identity.ts:88, 998 |
| Links this device made, incl. a pre-signed handover word | `links.json` | P/inviting.ts:86-88, 157-173 |

**Append.** There is no append: the whole `records.json` is rewritten for each record kept (recordStore.ts:102-105, 230-236). Records taken from a peer are written once per batch (recordStore.ts:82-100). **[certain]**
- The write is `writePrivate` → `writeAtomic`: temp file beside it, `fh.sync()`, rename over (H/base/keys.ts:51; core/kernel/src/node/write-whole.ts:52-71). **[certain]**
- The folder is fsynced only on linux/android (write-whole.ts:104-110) — not on macOS or iOS. **[certain]**
- Writes from one process are serialised per file (`inTurn`, keys.ts:44-52). No cross-process lock was seen. **[suspected]**

**Read at start.** The whole file is parsed and each record's signatures re-verified by `readRecord` (recordStore.ts:117-145; records.ts:394-427). **[certain]**
- A record that fails verification is silently filtered out (recordStore.ts:141); the next write makes that loss permanent. **[certain]**
- An unparseable file is renamed to `records.json.damaged-<ms>` and read as empty, with no message (recordStore.ts:135-139). **[certain]** The pin stays, so the policy becomes "awaits" (P/judging.ts:50); a sole device or the writer then has no policy. **[suspected consequence]**

**Caches.**
- `recordsCache` is trusted while the file's `mtimeMs:size` is unchanged (recordStore.ts:69-71; config.ts:73-76). **[certain]**
- `held` index (recordStore.ts:168-176), `policyMemo` and `orderMemo` (identity.ts:1392-1450) are in memory, keyed on a generation count. **[certain]**
- No on-disk index of the policy exists; it is recomputed from the records every run. **[certain]**

## II.2 Who writes

**Anyone appends ops.** `makePolicy` signs with the device's signing key, parents = current heads, then `decide` → `records.json` (P/policyMaking.ts:101-121; identity.ts:1842-1864). **[certain]**

**One device orders them.** The "writer" is a signing key appointed by a checkpoint carrying `n` (P/checkpoints.ts:7-20, 229, 250-265). The UI calls it the "primary device" (C/strings/people.ts:140-158). **[certain]**
- The choice is stored nowhere but in the checkpoint records. Every device derives writer, owner-at-chain-end, `open`, `ended`, `dispute` by `readChain` (checkpoints.ts:169-317), via `recordOrder` (policyOrder.ts:76-104). **[certain]**

**How a device becomes writer** (P/checkpointing.ts:230-232). All of these must hold:
- the seat is vacant (no writer, term ended, or writer's key no longer the owner's by the identity's own word; checkpointing.ts:343-348);
- this is a device of the owner at chain end (309-313);
- and one of: the person asked (`takeTerm`, 183-186); or there is no chain and this key signed the pinned genesis (`begunBy`, identity.ts:1160); or the owner has no other device in (316-327).
- An admin's `drop` of the writer's key does not vacate the seat (checkpointing.ts:340-341; checkpoints.ts:256-262). **[certain]**

**What non-writers do.** Nothing special. Their op sits in the "tail" and already counts on every device holding it, because the policy is read over chain + tail (policyOrder.ts:85, 193; log.ts:334; identity.ts:1399-1402). **[certain]**

**If the writer never comes:**
- The tail stays effective but unsettled forever. **[certain]**
- Health shows "waiting…" after `UNSETTLED_MS` (C/workspaceHealth.ts:72). **[certain]**
- No handover or tidy is possible elsewhere (members.ts:509; identity.ts:1046). **[certain]**
- At 20,000 ops a device takes only owner/admin ops (records.ts:496, 529-530). **[certain]**
- The only exit: the owner's identity revokes the lost writer's key, then a person presses "Make this the primary device" (automatic only if exactly one owner device is left). **[certain]**

**policyWaiting.** In memory only; gives up after 60 min of asking (policyWaiting.ts:6, 27-48). `givenUp` resets on restart. **[certain]**

## II.3 Ordering, counted, settled, checkpoints, tidy

**Order** (`logOrder`, log.ts:72-336): keys the chain places, in chain order, then the tail sorted topologically.
- Dependencies: parents, the claim on the signer, the key-event that brought the key in, admits before joins.
- Among free entries, by rank: identity start, claim, operation, removal, cut, handover last (log.ts:52-56, 308). **[certain]**
- Each op is judged only by what precedes it (`policyByLog`, log.ts:349-397; judging.ts:92-134). **[certain]**

**Terms.**
- "Counted/applied": not refused where it fell (judging.ts:128; P/policy.ts:146, 179). Refused ops become `clashes` (judging.ts:124-126). **[certain]**
- "Settled/placed": the key is in a checkpoint of the chain read (policyOrder.ts:33-35). **[certain]**
- "settles": how many tail entries may be placed now, i.e. those before the first naming a record not held (log.ts:333-335). **[certain]**

**The tail is not stable.** The writer places its own tail as it stood when it wrote (checkpoints.ts:342-347). A device holding other records had another provisional order, so an op that counted locally (a join, an admit, a removal) can stop counting once placed. The help text says so (people.ts:158). **[certain by construction]**

**Checkpoints** are `checkpoint` records: `previous`, `placed[]`, `state` hash, optional `n`, `signer` + proof (checkpoints.ts:41-61; records.ts:367).
- Written only by `Checkpointing.write` (checkpointing.ts:286-301). **[certain]**
- Triggered by an in-memory 1–2.5 s timer after any record taken or made (checkpointing.ts:23, 114-126; P/node.ts:591, 1129, 1143). **[certain]**
- Gated by `mayWrite`: not closing, joining or copying, and a copy must first hold what the device it came from holds (P/nodeMembership.ts:154, 328-337). **[certain]**
- Rate limit 60 per hour, retry after 10 min (H/selfWrites.ts:19; checkpointing.ts:25, 122). **[certain]**
- Uses: the order; who is owner and writer; making handovers final (checkpoints.ts:268-273); letting a `revoke-key` be taken from anyone (records.ts:564); a state hash that is only reported if it differs (checkpoints.ts:315). **[certain]**

**Tidy ("log begun again").**
- Automatic trigger: writer, term standing, nothing waited for, no dispute, nothing left to place, and either ≥5,000 ops since the last beginning (judging.ts:381; identity.ts:1166-1178) or a pre-34 log with every member device met (checkpointing.ts:200; identity.ts:1020-1023). **[certain]**
- By hand: `PEERS.beginAgain` (H/http.ts:671-675 → checkpointing.ts:166-180). **[certain]**

Steps, in order (identity.ts:1040-1062, 1272-1305):
1. Sign a new genesis `{state, after: pin, at: last checkpoint, who[], secret}` and store it in `records.json`.
2. Append to `beginnings.json`, with the count of this device's unplaced ops (`mine`).
3. Unset `kuraa.revokedlinks`.
4. Unset `kuraa.handover` and clear `agreed`.
5. Delete `links.json`.
6. Delete `log-from-before` and `met-since.json`.
7. `setPin(new)`.
8. `leaveBefore`: write `logs-before/<old>.json`, then rewrite `records.json` without the old ops, checkpoints, acks and links (1316-1348).
9. Reconcile.
10. `told()` gossips it.
11. On the next timer the same device writes a first checkpoint appointing itself, because `begunBy === key` (checkpointing.ts:231).

**Other devices** follow by `goOnIfBegun`, after every batch taken and at start (identity.ts:1877; node.ts:579).
- They follow only a genesis signed by a key that is the owner's now, or by the chain's writer, and whose state they do not compute differently (identity.ts:1220-1225, 1243-1265). **[certain]**

**In-flight ops.**
- This device's unplaced ops are dropped and counted (identity.ts:1289-1290); the UI says "…may not have been kept… make them again" (C/strings/settings.ts:345). **[certain]**
- Ops made under the old genesis by a device still behind get verdict `wait` on every device ahead (records.ts:518-526, 553). `wait` records are not stored (intake.ts:245-248). **[certain]** So those ops — including a join, an admit or a removal made on the behind device — are permanently lost. **[suspected consequence]**
- Unused invite links die: grants are bound to the genesis (judging.ts:396; inviting.ts:192 "the link is for another history of this workspace") and `links.json` is deleted. The tidy dialog says so (people.ts:154). An automatic tidy at 5,000 ops does this with no dialog. **[certain mechanics; consequence suspected]**

**Offline devices** walk forward one beginning at a time (identity.ts:1311-1312).
- If ownership was handed on and the log tidied while a device was away, it cannot verify the new genesis. It reports `missed`: "ask… for a new invitation link" (identity.ts:1126-1146; settings.ts:347). **[certain]**

**Crash during a tidy.** Each step is idempotent and redone by `goOnIfBegun` at start (identity.ts:1292-1293; node.ts:579). **[certain as designed, not run]**

## II.4 Handover, changing the primary device, and recovery

**Changing the primary device (same owner).** `takeTerm` (checkpointing.ts:183-186) on the device that wants it writes an appointing checkpoint — possible only if the seat is vacant. A standing writer on another device must first end its term ("Stop on this device", `endTerm`; `canMove`) and that ended checkpoint must reach the taker. Both devices are therefore needed, in sequence, unless the old one's key is revoked by the owner's identity. **[certain]**

**`Members.makeOwner`** (P/members.ts:502-512; route `PEERS.owner`, http.ts:752-756):
1. Require an identity here.
2. Require that the new owner has a device in (`hasDeviceIn`, identity.ts:710).
3. `placesHere()` = `mayPlace() && takeTerm()` (checkpointing.ts:269-283). `takeTerm` can write an appointing checkpoint before anything is signed. If the person then declines the prompt, the primary device has silently moved here. **[certain]**
4. `PolicyMaking.handOver` (policyMaking.ts:187-205): checks owner, `who` is a member, parents = heads. The owner's identity signs `handoverText(workspace, genesis, who, n = handovers+1, device signing key)`, either by an on-device prompt or on the server that keeps the identity (P/handover.ts:18-30). The `owner` op is signed by the device key, tried (`mustCount`), then stored.
5. `placeAll()` (checkpointing.ts:254-261) writes the checkpoint that places it. That checkpoint ends this writer's term (`open`; checkpoints.ts:269-278). On failure: "The workspace is handed on, but that is not settled here yet" (members.ts:511), with the op already on record. A rate-limit `HeldBack` thrown here surfaces as a raw message (selfWrites.ts:26-29). **[certain]**
6. Gossip via `told()`.

**After a handover.** A device of the new owner becomes writer only if asked, or if the new owner has exactly one device in (checkpointing.ts:231). With two or more devices there is no writer until the new owner presses "Make this the primary device" (`canTake`, checkpointing.ts:110; people.ts:146). **[certain]**

**Finality.**
- The judging has no undo. Only the current owner's identity key can sign an `owner` op, and `n` must equal `handed + 1` (judging.ts:494-508). **[certain]**
- Handovers by a device key alone are always refused (judging.ts:506-508). **[certain]**

**Old owner offline.** Nothing can be done in the log by anyone else. Lost for good:
- (a) The owner recovers their identity elsewhere. The key-event cuts the old writer key (checkpoints.ts:161), and the recovered device appoints itself in the checkpoint that places the recovery (checkpoints.ts:11-13, 250-265).
- (b) Otherwise, a claim.

**Claim (fork)**, `Host.fork` (H/syncing.ts:98-131):
1. Refuse if the owner would have to leave (`whyNotLeave`, members.ts:936-939).
2. Compute `founding()`: new genesis state and places offered (P/founding.ts:50-68).
3. `announceFounding`: a `founded` record (members.ts:816-827).
4. `leave()`: a self-`revoke` op (members.ts:918-933).
5. `reachedSince`: bounded wait for connected peers to hold both (P/gossip.ts:156-187).
6. Close peers.
7. `forkUnder` → `beginAgain` (identity.ts:1375-1379): `letGoOfPolicy` (rewrite `records.json` without policy, ack, link, revoke-link, checkpoint; unset `kuraa.revokedlinks` and `kuraa.genesis`; delete links, beginnings, logs-before and markers; identity.ts:1354-1369), then `secretAnew`, then `found` (new genesis + `setPin`; policyMaking.ts:366-371).
8. Restart peers.
9. `react()` gives places.

**Others** see the `founded` notice (founding.ts:137-164; people.ts:507-515). They do nothing by default. To move, they need an invite link from the claimant, then `goOnIn` (syncing.ts:137-166): `joined` record → `leave` → `reachedSince` → close → `leaveFor` (let go of policy, unset secrets, pin the claim's genesis; identity.ts:935-940) → `joinWorkspace(inPlace)` → restart. **[certain]**
- Places are given back by `placesToGive` (founding.ts:174-199), and by link in `givePlacesByLinks` (P/reacting.ts:156-181). **[certain]**

**Hand-back link.** The owner's identity pre-signs a handover at link creation, with `n = handovers+1` and the making device's signing key (inviting.ts:157-161). It lives only in that device's `links.json` (inviting.ts:173).
- Only that device can finish it, and only when `mayPlace` (reacting.ts:170-180). **[certain]**
- If another handover counted meanwhile, `n` is stale and the op is refused. The error is only logged, then `placeDone` consumes the link (reacting.ts:179-180). **[certain]**

**Recognise.** Grants → perms → spaces → remove → `continues` record, as separate ops with no journal (P/continuity.ts:81-97). **[certain]**

## II.5 Races (policy)

| Race | What the code does | Cite |
|---|---|---|
| Two devices make ops at once | Both are kept; one deterministic order; the loser is a `clash`; the UI offers Make it again (`redo`). No wins-rule beyond the ranks. **[certain]** | log.ts:52-56; judging.ts:124-126; policyMaking.ts:214 |
| Two writers, same owner | Nobody is appointed over a standing writer. Among branches: signed-out writer last, then most appointments, then longest, then least id. Silent. The loser's places are placed again, and a writer made while behind re-bases. **[certain]** | checkpoints.ts:262, 304-307, 30-32; checkpointing.ts:210-220 |
| Two writers, different owners | `dispute: true`; every device reads the same branch; no automatic resolution. UI: "…two histories…" **[certain]** | checkpoints.ts:313; settings.ts:340 |
| Two checkpoints after the same one, in one process | Serialised by the `writing` promise. **[certain]** | checkpointing.ts:133-139 |
| A checkpoint that does not count | The "written already" memo is in memory only, and checkpoints are not de-duplicated by subject, so it is rewritten once per run. **[suspected]** | checkpointing.ts:97, 238; recordStore.ts:195-208 |
| Two handovers | The second fails `n !== handed+1`. A manual handover against a link's pre-signed one loses the link's silently. **[certain]** | judging.ts:502 |
| Two tidies by two owner devices | Everyone converges on the one signed by a key that is the owner's now, then the lesser id. Devices under the other lose everything made under it. **[certain]** | identity.ts:1213, 1286-1289 |

## II.6 Crash windows (policy)

| Killed between | On disk after | What resumes it |
|---|---|---|
| Op stored, not gossiped | Record in `records.json` | Start marks all held as told (node.ts:581; gossip.ts:190); peers ask when the hello digest differs (gossip.ts:255). Needs a connection. **[certain]** |
| Op stored, checkpoint not written | Tail entry | Timer is memory-only; `orderChanged()` at start (node.ts:591). **[certain]** |
| Mid-batch of records taken | Nothing of the batch (recordStore.ts:82-100) | Peers re-offer at the next hello. **[certain]** |
| Record kept, not applied to remotes, secret, revoked links | `unapplied` flag in memory (identity.ts:1780) | `reconcile()` at every start (node.ts:577). **[certain]** |
| `makeOwner`: after `placesHere`, before the op | Appointment checkpoint only | Nothing; this device stays the writer. **[certain]** |
| `makeOwner`: op stored, `placeAll` not done | Handover in the tail | The writer's next `writeNext` places it (checkpointing.ts:230-243). **[certain]** |
| `endTerm` on removing a workspace, with no peer connected | Ended checkpoint not heard | Refused first only when a person asked and `canMove` or `stoodDown` (H/hub.ts:1504-1511). **[certain]** |
| Tidy, any step | Mixed | `goOnIfBegun` at start (node.ts:579). **[certain as designed]** |
| Fork: after `leave()`, before `forkUnder` | Device is out of the old workspace, no claim | Nothing. It starts as "removed, not syncing" (node.ts:586) and the UI offers Claim again (identity.ts:907). **[certain]** |
| Fork: after `letGoOfPolicy`, before `found` | No policy records, no pin, maybe a new secret | Nothing. `ensureGenesis` runs only for `fresh` (policyMaking.ts:358). A re-claim finds no policy, so no places are offered (founding.ts:51-54). **[certain steps; outcome suspected]** |
| `goOnIn`: after `leaveFor`, before the join completes | Pin = claim's genesis, no secret, no policy | `finally` restarts peers; nothing retries the join. **[certain steps; "stuck" suspected]** |
| `recognise`, midway | Some grants and perms made | Nothing automatic. If the crash is after the removal, a rerun fails "no longer in the workspace" (continuity.ts:69) and the `continues` record is never written. **[certain]** |

## II.7 Things only one device can do (policy)

| Act | Who | If that device is gone for good |
|---|---|---|
| Place/settle anything | The writer | Owner's identity revokes its key elsewhere, then a human "Make this the primary device". With no owner identity left: claim. |
| Hand over ownership | The writer, with the owner's identity present or server-kept (members.ts:509) | Same as above. |
| Tidy | The writer (identity.ts:1046) | Same as above. |
| Finish a hand-back link or a place-by-link | The device that made the link (`links.json` is local; reacting.ts:158-180) | Never completes; make a new link. |
| Unstick a lost writer | Only the owner's identity (an admin's drop does not; checkpointing.ts:340-341) | Claim. |
| Pick the writer among several owner devices | A person at one of them | Stays "needs a primary device". |

## II.8 Memory-only state and runtime checks (policy)

- **Checkpointing:** `timer`, `written`, `notCountedSaid`, `writing` (checkpointing.ts:94-98, 139). The timer is `unref`'d (125); on a phone going to background it may never fire before suspension. **[suspected]**
- **Identity:** `agreed` (1440), `followed` cache (895), `policyMemo`, `orderMemo`, `unapplied` (1780), the serial queue.
- **RecordStore:** `pending` batch. **Intake:** `overShare`, `tooLarge` (intake.ts:173-178). **PolicyWaiting:** everything. **Gossip:** `toldSigs`, `asks`, `changeWaiting` (gossip.ts:195-198, 385-387). **NodeMembership:** `recordsAwaited` timer, which gates `mayWrite` (316-337). **Node:** `leaving` flag (gossip.ts:324).
- **Runtime checks:** none for Node versus Bare in the policy files. Only platform checks: write-whole.ts:20, 105 (win32 rename retry; linux/android folder fsync). **[certain]**

## II.9 Messages (policy) and their evidence

- "Since X, changes… are waiting for the owner's primary device" / "…your primary device. If it is lost, sign it out…": the oldest placeable tail record is older than `UNSETTLED_MS` and the writer is elsewhere (C/DevicesSection.vue:100-103, 165; people.ts:140, 144; settings.ts:335).
- "…waiting for the owner to open it with this version": no chain and a tail exists (`notBegun`, checkpointing.ts:355; people.ts:141).
- "…a change… has not arrived here": `waitingFor` set (people.ts:142; settings.ts:338).
- "This workspace needs a primary device…" + "Make this the primary device": `canTake` (checkpointing.ts:110; people.ts:146, 151; DevicesSection.vue:224).
- "This is the primary device." / "The primary device is {device}." / "…one of the owner's.": derived writer (C/WorkspaceKept.vue:65; settings.ts:419-421).
- "Change the primary device…", "Stop on this device": `canMove` (WorkspaceKept.vue:26, 177; people.ts:148-150).
- "Tidy the record of changes…": shown whenever the writer is here (WorkspaceKept.vue:178; people.ts:153-155).
- "…two histories that disagree about who owns it…": `dispute` (settings.ts:340).
- "This device and the owner's read… differently. Update Kuraa on both.": state hash differs (people.ts:157; settings.ts:342).
- "{n} changes you made… may not have been kept…": `beginnings.json` `mine` within 7 days (identity.ts:81, 1154-1156; settings.ts:345).
- "The owner's device has restated who is in… not accepted": `differs` (settings.ts:346).
- "This device was away… Ask… for a new invitation link.": `missed` (settings.ts:347).
- "Claimed. Invite people to move over…" (people.ts:505): when the fork route returns, i.e. after the local fork; peers may not have heard if `reachedSince` timed out. **[suspected]**
- Host errors: "This device could not do that now. Try again once it has finished syncing." (http.ts:666; checkpointing.ts:168 — returned for any `orderHere` false, including "not the owner's device"); `NOT_SETTLED_HERE` "Another of your devices confirms changes…" (members.ts:165); "{name} has no device in this workspace…" (members.ts:508); "The workspace is handed on, but that is not settled here yet" (members.ts:511); `NOT_THE_WRITER`, `NOT_ALL_PLACED` (identity.ts:91, 99, 1047, 1057); `HeldBack` "Kuraa made N changes of this kind… holding off" (selfWrites.ts:26-29).

---

# Part III. Removal, return and the workspace's keys

Names that do not match the brief:
- `letGo.ts` is not about leaving a workspace. It is about past versions of large files fetched when opened (`P/letGo.ts:1-11`). The "1 s let-go" is `NodeMembership.letGo` (`P/nodeMembership.ts:26, 239-243`).
- `workElsewhere.ts` is work done by other devices (runs, renders), not unsent work.
- There are **two keys per device**: a **device key** per workspace copy (transport identity, `identity.deviceKey()`, new for every copy/folder), and a **signing key** per person per computer (`signingFile` beside the person file). Removal acts on the signing key; firewalls, `held`, `removedKeys`, bans and links act on the device key. Several copies on one computer share one signing key (`P/deviceCopies.ts:1-8`).

## Shared machinery

**M1. Making a record** (`Identity.decideNow`, `P/identity.ts:1842-1864`):
1. Sign with the device key.
2. `store.keepRecord` writes the whole of `records.json` (`P/recordStore.ts:21, 192-246`), atomically.
3. `applyOrLater` → `apply` (`:1818-1824`): for `policy`, `vouch`, `key-event`, `signs`, `revoke-key` (`CHANGES_WHO`, `P/intake.ts:41`) and `checkpoint` it runs `applySecret`.
4. `syncRemotesOrLater`.
- If step 3 throws, `unapplied = true` and `reconcileNow` runs before the next record and at every start (`P/identity.ts:1776-1797`, `P/node.ts:577`).

**M2. Telling the others** (`Gossip.changeNow`, `P/gossip.ts:389-428`), in this order:
1. `refresh` (re-reads who is out).
2. `acknowledge` (an `ack` record).
3. `sayCutoffs`.
4. `secretChanged` → `retopic` → `rekey`.
5. `retopic` again.
6. Send records not yet in `toldSigs` (memory) to every accepted link, then a new hello with the records digest.
7. `letGo` each link whose device is now out.
- `link.send` is fire-and-forget (`P/link.ts:805-807`). No acknowledgement is waited for, except in `Gossip.reached` (`P/gossip.ts:156-187`), used only by fork/goOnIn.
- **Retry:** at start all held records are marked told (`P/node.ts:581`). Delivery then relies on the digest in each hello → `want` → `answerWant` (`P/gossip.ts:252-276`) at every connection.

**M3. A device taking records** (`Gossip.takeRecords` → `changed`, `P/gossip.ts:304-358`):
- If it is now out itself: log, `membersChanged`, `close()` (`:325-331`).
- Otherwise: dial new members; for each device now out, send it the records and `letGo` its link (close after 1 s, unref'd timer); `secretChanged`; raise `lost` events; `readersChanged`; `membersChanged`.

**M4. Who is out** (`devicesFrom`, `P/who.ts:316-348`):
- A device is out if its latest `signs` key is cut (revoked/left behind) or is in `policy.out.keys` (dropped), or if its person is in `policy.out.people`.
- `back` (may come back) holds only devices out by a **revocation**, not dropped, whose person is still in (`:328`).
- Memory copies in `NodeMembership.removedKeys` / `comingBack` are refreshed only in `refresh()` (`P/nodeMembership.ts:246-254`).
- Firewall: `refuse(key) = removedKeys.has && !comingBack.has` (`:287-289`).

## III.a Removing a device, not lost

Two routes that do different things.

### a1. People view → `PEERS.removeDevice` (`H/http.ts:687-707`) → `Members.removeDevice` (`P/members.ts:325-349`)

Page: `C/MemberView.vue:104` sends `removeDevice(key, elsewhere, elsewhere)`, so not-lost means `secret:false, closeLinks:false`.

1. **Remover — checks** (`:326-335`): not this device; is a member; not a server's device; `mayRemove`; target signing key is not this computer's own (409 `ANOTHER_COPY_HERE`).
2. **Remover — `identity.retire(target)`** when `secret === false` (`:337`). Memory-only `Set` on this workspace's `Identity` (`P/identity.ts:835-840`).
3. **Remover — `revokeOwn`** (`:357-376`), only if the target is this person's and the identity is read from this computer.
   - `identityAct` → `keys.revokeKey(key)` appends `{key, proof, by}` to `revoked.json` beside the person file in the data dir (`P/person.ts:1136-1143`, `P/revoked.ts:71-93`). Atomic. **No `lost` flag is passed here.**
   - Then `node.signingKey()` → `syncPerson` (`P/self.ts:258-336`) → `KeyRecords.revokeKey` (`P/keyRecords.ts:219-234`) makes a **`revoke-key` record** with `heads`/`inSpaces` (the remover's tips: the cutoff), `policyHeads`, and no secret because the key is retired. Written by M1.
   - If the identity key is not on this computer, `revokeKey` throws and `revokeOwn` returns false (`:369-373`).
4. **Remover — otherwise `dropKey`** (`:340`; `P/policyMaking.ts:379-383`): a **policy op `drop`** `{key, cutoff, inSpaces, open?, secret}`. `withSecret` (`:150-157`) always draws a new secret, whatever `secret:false` said. Made only if it would count.
5. **Remover — `closeLinks({joinedBy})`** (`:343`, `:565-598`): for each open any-person link the removed key joined by, a `revoke-link` record plus a policy `unlink` (`P/inviting.ts:251-255`).
6. **Remover — `membersChanged`** (M2); then `setTimeout(link.close, 1000).unref()` (`:347`).
7. **Route** (`H/http.ts:701-704`): if revoked, `personChanged(host)` → every workspace's `node.signingKey()` → `syncPerson` there says the same revocation (`H/hub-person.ts:96-99`). `settingsKeyAnew` only if `secret !== false`. (**→ hand-off** for the settings key.)

**Retries:**
- `revoked.json` written but record not made: `syncPerson` at every start re-says each entry (`P/self.ts:327`). But `retired` is gone by then, so the retried revocation **carries a new secret** (certain).
- Step 5 not reached: nothing resumes it for a non-lost removal.
- Records not delivered: M2's digest gossip.

**After the cutoff:** a commit signed by the cut key counts only if it is one of, or an ancestor of, the cutoff commits. It waits if a cutoff commit is not held, or its space is open. Otherwise it is cut (`P/cuts.ts:91-102`; `P/gate.ts:296-343`). A cut change is left out of merges and noted as `Kuraa-Refused: <commit> <path>` in the merge message (`H/merging.ts:567`). The cutoff is the **remover's** tips only (plus any other revoker's), so work the removed device had sent to a server but not to the remover is cut too (certain).

### a2. Settings › You → `PERSON.revoke` (`H/person-routes.ts:159-190`)

1. `keys.revokeKey(key, {lost: elsewhere})` writes `revoked.json`. Where a server holds the identity, `accountAct` signs and `keepRevoked` stores it (`:165-169`).
2. `personChanged` → each workspace's `syncPerson` → a `revoke-key` record. `retire` is never called here, so every workspace where a device signs with the key gets a **new secret**, even when not lost.
3. No `closeLinks` unless lost.

## III.b Removing a device as lost

**From People** (`removeDevice(key, true, true)`):
- Same as a1 but not retired, so the `revoke-key` carries a new secret (`P/keyRecords.ts:227-228`), sealed to every device in except those signing with the key.
- `closeLinks({})` closes every open link (`P/members.ts:343`).
- `settingsKeyAnew` (`H/http.ts:703`).
- **The record is not marked `lost`** (`P/members.ts:368` passes no option). So other workspaces and other devices do not close links (certain).

**From Settings › You** (`elsewhere: true`):
- `revoked.json` entry has `lost: true`; records carry `lost: true` (`P/self.ts:327`).
- Every device that takes one raises `events.lost` (`P/gossip.ts:354`) → the hub's `lostKey` → `Peers.lostHere` in every workspace (`H/hub-person.ts:429-433`).
- `Reacting.react` runs `lost(r)` for every lost revocation on record at each start (`P/reacting.ts:118-122`; `lostSaid` is memory-only).
- `lost()` (`:191-199`): re-say the revocation if this person's or an admin's (with its own new secret), then `closeLinks(before r.at)`.
- Also `settingsKeyAnew` and `handYouAgain` (`H/person-routes.ts:183-188`).

**Another person's device** ("Block", `C/MemberView.vue:79-94`): `removeDevice(key, undefined, true)` → `drop` with secret, all links closed. Permanent: `policy.out.keys` is never in `back`.

**Sealed space keys** are not rotated by the removal itself. See III.i.

## III.c Removing a person (taken out)

`PEERS.removePerson` (`H/http.ts:771-781`) → `Members.removePerson` (`P/members.ts:543-552`):
1. `adminOp({t:'revoke', group: WORKSPACE, who, cutoff, inSpaces, open?})`. `withSecret` seals a new secret to every device except that person's (`P/policyMaking.ts:150-178`). Tried first (`mustCount`).
2. If not self: `closeLinks` — only the links they joined by, or all if ticked.
3. `membersChanged`.

**Differences from a/b:** a policy op, not a key record; the cut is on the **person** (`policy.out.people`, why `takenOut`), not on a key; they can return by a new link; no explicit 1 s link close (M2 step 7 does it); no `settingsKeyAnew`; `open` spaces: spaces they read that the remover holds nothing of are left open until a reader's device says a `cutoff` op (`P/spaceCutoffs.ts:22-46`, `P/node.ts:896-904`), their work there waits meanwhile.

## III.d Removing a server

`Members.removeServer` (`P/members.ts:385-407`). Owner only (`:390`).
1. Not for good: `revoke` of the server's key from WORKSPACE, with secret, cutoff `cutoffFor(null)`.
2. For good: `dropKey(serverKey)`. The key never comes back.
3. Unused server links this device made are revoked (`:397-401`).
4. `membersChanged`; each server device's link closed after 1 s.

- No `closeLinks` for other links.
- The page says "It stops syncing and deletes its copy" (`C/strings/people.ts:200`). The route comment says "it keeps its copy" (`H/http.ts:722`). Deleting code was not found on the peers side (a comment at `H/hub.ts:1554`).

## III.e What the removed device sees and does

1. **Connected:** the remover (or any device taking the record) sends it the records, then closes its link after 1 s (`P/gossip.ts:338-345, 426`; `P/members.ts:347`). On taking them it runs M3 and closes its node (`:325-331`).
2. **Offline when removed, comes back:**
   - Dropped or person out: every member's firewall refuses it before hello (`P/nodeMembership.ts:287-289`) — it hears nothing at all. If a hello is heard (LAN, server path), it gets `bye` "this device was removed from the workspace" (`P/hearing.ts:32, 309`).
   - In `back`: it is heard. If it shows no new key it is sent its `signs` and `revoke-key` records, then the bye (`:323-327`).
   - The bye is sent, then the link closed after 100 ms (`:170-174`). No acknowledgement.
3. **On a bye** (`P/inbox.ts:79-87`): log "… turned this device away: …", `link.refused = true`, `events.refused`. Re-lookup then follows the schedule only (`P/node.ts:1054`).
4. **At next start:** `node.start` sees itself in `removed()` and closes before the transport starts: "this device is out of the workspace … not syncing" (`P/node.ts:585-589`).
5. **Folder:** untouched. The only state is the records in `records.json`. `status().removed/mayComeBack/mayFoundAlone` are recomputed from records each time (`P/peers.ts:1280-1290`).
6. **Unsent work:** stays in its branches. Nothing is written about it at removal.

## III.f Coming back

### Signed in again with a new signing key (after a revocation) — **→ hand-off** for the sign-in itself

1. The hub's `comeBack` restarts each workspace's syncing (`H/hub-person.ts:436-438`, `H/syncing.ts:202-212`).
2. `Peers.start` → `returned.note()` (`P/peers.ts:564`; `P/returned.ts:62-73`): if `returned.json` (state dir, atomic) names a different key, it appends `{old key, every refs/heads and refs/spaces tip}` and the new key.
3. `syncPerson` makes `signs` and `vouch` for the new key. Locally the device is in again.
4. **The others:**
   - `comingBack` devices are unbanned (`P/nodeMembership.ts:254`).
   - `shownIn` weighs its proof **only if `link.belongs`**, i.e. its hello proves the **current** secret (`P/hearing.ts:198, 360-361`; `secretbefore` is not tried). A removal as lost (or the non-retired retry, or a2) made a new secret that was deliberately *not* sealed to this device — so the returning device cannot prove itself this way.
   - Otherwise it is turned away as REMOVED (`:323-327`).
   - It is let in without the secret only if the others already hold its new `signs`/`vouch` from someone else's gossip. Then `handSecret` gives it the secret (`:446`).
   - The other way in is `node.handedOn` (`P/node.ts:682-690`), driven by the settings store (→ hand-off).
5. **Put back** (`ReturnedWork.round`, `P/returned.ts:100-163`), on start and on every ref move:
   - For each noted ref, find merges (up to 500) with `Kuraa-Refused` trailers naming commits that are ancestors of the noted tip, signed by the old key and cut.
   - Make one commit of those paths on the merge base, signed with the new key; bring it in as own work.
   - A ref is struck off after the first round that found any merge (`:112-116`).
   - Only runs where the cut's person is this person (`:107`).

### What is left over, and what clears it

| Leftover | Where | Cleared by |
|---|---|---|
| `removedKeys` / `comingBack` | memory (each other device) | recomputed in `refresh` |
| Hyperswarm ban | memory | `unban` at `refresh` (new `back` keys only) and on link close (`P/node.ts:1046`) |
| Stale secret | config | lockbox, `handSecret`, or `handedOn` |
| `revoked.json` entry | data dir | only a recovery's `forgetRevoked` (`P/revoked.ts:55`) |
| Cut on the old key | records | never |
| `retired` | memory | process exit |
| Own sealed-ref chain signed by the old key | `sealed.git` | remade whole (`P/sealedRefs.ts:390-393`) |
| Dropped key | records | nothing; a join with it ends "removed … for good (lost or stolen)" (`P/welcomes.ts:231-239`) |
| Person taken out | records | a new link |

### Re-invited by link

- A removed copy joins into a **new folder** with a new device key. The old entry is taken off the list, "its folder as it is" (`H/hub-joins.ts:196-213, 315-318`).
- The new copy has no `returned.json`, so the old folder's unsent work is not put back (suspected: no code path connects them).
- Once the person's new join counts, the old copy's device is "in" again by M4. But the old copy closed itself and never syncs, so it stays "removed" locally (suspected).

## III.g Leaving a workspace on one device

**From the page:** "Leave this workspace…" → `api.removePerson(you.id)` (`C/SettingsWorkspace.vue:92-108`) → path c on oneself. It does **not** use `Members.leave`.
- Owner refused (`OWNER_STAYS`). Refused where a server keeps the identity (`H/http.ts:775-778`).
- Nothing is deleted. Links are kept (`P/members.ts:549-550`).
- The node is not closed by this path. It closes when it next takes a record, or at next start.
- It leaves the **person** (every device), not this device.

**Removing the workspace from this device's list** (hub `removeWorkspace`, `H/hub.ts:1504-1511` region): ends this device's writer term if it holds it (refused first when a person asked and `canMove`/`stoodDown`); the workspace is not told the device is gone — its device stays a member in the records. **[certain for the term; "not told" suspected, hub.ts not read in full]**

**`Members.leave`** (`P/members.ts:918-933`) is used only by `fork` and `goOnIn` (`H/syncing.ts:100-165`):
1. `node.leaving()` (memory flag: stops `rekey` and self-close).
2. Revoke self.
3. `reachedSince` waits until connected devices echo the records back, or a timeout.
4. Close.
5. `fork` (new genesis and secret) or `leaveFor` (unset `kuraa.secret` and `secretbefore`, set pin), then join in place.

**Interrupted:** each step is a separate write and nothing records "leaving under way". After a stop the copy is out of the old workspace and has not forked or joined (suspected stuck; the page would show `removed`).

## III.h The workspace secret

- **What:** 32 random bytes (hex).
- **Copies:** config `kuraa.secret` in each device's workspace repository (`P/config.ts:139-191`, chmod 600); `kuraa.secretbefore`, one generation only (`P/workspaceSecret.ts:197-201`); `kuraa.originsecret` for forks; `node.ws.secret` in memory; `WorkspaceSecret.drawn` in memory (`:106`); sealed lockboxes inside the removal record, one per X-Wing key (`:133-151`); the copy in "your settings" (→ hand-off; `handedOn`); the hash in every link (`secretHash`, inviting.ts:170).
- **A new device gets it:** in the welcome (`P/welcomes.ts:120, 192-209`), checked against the last counted removal's hash, or the link's `secretHash` from a server (`P/workspaceSecret.ts:230-236`).
- **Rotation:** drawn by the remover inside every `revoke` from WORKSPACE, every `drop`, and every `revoke-key` where another device signs with the key and it is not retired. "Current" is the last such record that counts, in record order (`currentSecret`, `:51-63`) — so it depends on the provisional tail order (II.3). Every device re-derives this at each record and at start, and opens its lockbox (`applySecret`, `:167-182`).
- **Devices with no named X-Wing key** get no lockbox. They are handed the secret in plain over a link, only at `letIn` when they failed `belongs` (`P/hearing.ts:446`) or when the sender's own secret changes (`P/node.ts:666-707`). It is accepted only if the receiver already holds the removal record (`handed`, `:207-214`).
- **What depends on it:** swarm topics, each member's weekly DHT key pair, the LAN key, and the hello's `belongs` proof (`P/topics.ts:22-54`). A change destroys and remakes the swarm; all DHT connections close (`P/nodeTransport.ts:457-472`).
- **A device with the old secret:** others still accept its weekly key for one generation (`secretbefore`, `:421-441`); it fails `belongs`; a member by records is let in and handed the secret; a returning device cannot prove itself (III.f); two rotations back, it is not found through the DHT (suspected; servers use plain device keys, `:408`).
- **A leaver or self-remover draws the secret meant to exclude them and writes it to its own config** through the `drawn` fallback (`P/workspaceSecret.ts:173`) (certain).
- **A link made before a rotation** carries the old `secretHash` in its signed text (inviting.ts:170-171); what a joiner let in by a server does with a mismatch is in Part I (join.ts).

## III.i Space keys, keyring, sealed refs/packs, backup key

**Epoch key (per space)**
- 32 bytes, made by any reader's device in `SpaceKeyring.prepare` (`P/spaceKeyring.ts:204-236`).
- The key itself is never written in clear (`opened` is memory). Epoch and lockbox records live in `space-keys.json` in the state dir (atomic), on readers and, for X-Wing lockboxes in sealed spaces, on every carrier.
- Sealed for: each reader's devices' named X-Wing keys, plus each reader's backup key's X-Wing half (`sealFor`, `:144-152`).
- A new epoch seals the previous epochs' keys (`back`), so the latest key opens all history (`P/spaceKeys.ts:112-123`).

**How a new device or reader gets it**
- A reader's device that opens the head seals a lockbox for it: in `sealToNamed` (on members/readers change, `:251-298`) or at its next `prepare`.
- So **a reader's device must be online after the newcomer's X-Wing statement is on record**. After that any carrier passes the lockbox on (`take`, `:436-483`).
- A link's `historyKey` gives the everyone-space without anyone online (`sealForLink`/`fromLink`, `:314-352`).
- Until then `prepare` returns null and reads wait (`keyAwaitedSince`, `P/sealedPacks.ts:438-446`).

**Rotation**
- Not a step of removal. It is derived: at each `prepare`, if any head this device opens is sealed for a key no longer wanted, a new epoch is made (`:221-231`).
- `prepare` is triggered on `readersChanged`/`membersChanged` (`P/nodeHistory.ts:412-437`), on every reader device that takes or makes the removal; and before every sealing (`P/sealedRefs.ts:395`).
- Any reader's device does it. Several at once make several heads, merged by the next `prepare` (`:225`).
- If no reader's device is online, nothing rotates and nothing new is sealed. If every reader is gone for good, only a recovery key opens the space (`recover`, `:359-384`).
- Dying mid-rotation: epoch and lockboxes are one atomic write (`keep`, `:120-128`). `sayAll` happens after the write and is retried by the digest exchange at each hello (`say`, `:416-422`).

**Suspected hole:** a **dropped** key is still its person's in `who`. `Identity.sealing()` (`P/identity.ts:722-755`) and the keyring never consult `policy.out.keys`. So epochs keep being sealed to a blocked device's X-Wing key while its person still reads. Revoked keys are excluded (they leave `personOf`).

**Sealed refs:** a bare repository `sealed.git` in the workspace git folder; state files `sealed-refs.json`, `sealed-read.json`, `sealed-copies.json`, `sealed-refused.json`, `sealed-collected.json` in the state dir. A chain is taken only if signed by its device's signing key **now**, and its person reads now, or once did by a key since cut (`P/sealedRefs.ts:907-917, 1018`).

**Pack logs:** Hypercore store plus `pack-logs.json`; marked transitional. A log whose signer no longer reads is kept 7 days (`UNREAD_GRACE_MS`, `P/sealedPacks.ts:376`).

**Backup key:** X25519, derived from the recovery key and named in the identity log (`P/backupKey.ts`). Its X-Wing half is named by a `backup-xwing` record and kept in `backup-xwing.json` beside the person file (`P/backupXwing.ts`). Never rotated except by a recovery.

## III.G Messages (removal) and their evidence

| Text | Where | Shown when |
|---|---|---|
| "This device was removed from your workspaces. Your work is still here. Sign in again to sync." | `C/strings/people.ts:133` | `status.removed && mayComeBack` (`C/DevicesSection.vue:150`), from local records |
| "This device was removed from the workspace and no longer syncs. Your work is still here. To rejoin, ask for a new invite link." | `:131` | `removed` otherwise. Also shown for a dropped key, where a link will be refused |
| "Or claim ownership from this copy." | `:136` | `mayFoundAlone` |
| "Join again…" | `:138` | `rejoins()` (`C/DevicesSection.vue:115`) |
| "This device was removed from your devices. Sign in again to use your workspaces here." | `C/strings/identity.ts:143` | `me.removed`: any workspace says `mayComeBack`, or own key among those cut (`H/person-acts.ts:35`) |
| "Remove X (seen …)?" / "It stops syncing your workspaces. It can come back by signing in again." / "It is lost or stolen" | `:158-163` | the remove dialog |
| "X is removed." | `:198` | route returned `revoked: true`. Says nothing of whether others have heard |
| "X is blocked here only. To block it in your other workspaces, remove it on the device that has your identity key." | `C/strings/people.ts:177` | `revoked: false`, i.e. it was dropped — after the fact |
| "Block X? It can never rejoin this workspace, and keeps its copy…" | `:175` | before dropping another's device |
| "Remove the server X? It stops syncing and deletes its copy." | `:200` | before removing a server |
| "Remove X? Their computers stop syncing and keep their copy. You can invite them back." | `:417-419` | before removing a person |
| "Leave X? Everyone in it is told. You keep your copy." | `C/strings/shell.ts:373` | before Leave. "Told" is not checked |

Bye reasons (logged; given to `events.refused`): "this device was removed from the workspace", "another workspace", "not paired with this device", "not in this workspace", older/newer Kuraa (`P/hearing.ts:32-47, 309-335`). Join end reasons: "this computer's key was removed from the workspace for good (lost or stolen), so it cannot join with it again" / "this computer is out of the workspace, and the link did not let it back in" (`P/welcomes.ts:233-235`).

---

# Part IV. The lists, merged

Each item: **[C]** read from code, certain · **[S]** suspected (inferred, not run).

## A. Facts kept twice

1. **Is this device in?** [C] Source: `records.json` (admit + join + signs + vouch, minus revoke-key/drop/revoke, in an order that depends on the tail). Copies: the hub's workspace list (this device "holds" it); the settings entry's holder list (→ hand-off); git remotes in config; `allowed_signers`; `letIn` map (memory, 10 min, `admission.ts:54`); `removedKeys`/`comingBack` (memory, `nodeMembership.ts:83-93`); Hyperswarm bans (memory); `held` (config); `joinedIn` (memory); the page's `status.removed`. Reconciled by `refresh()` and `reconcile()` at start and on record changes; the hub list and the settings entry are reconciled with the records by nothing (a device removed from the list stays a member; a member device with no folder stays in People).
2. **Which device is this?** [C] Device key (per folder) vs signing key (per computer) vs person. A re-join, re-copy or "join again" (`hub-joins.ts:196-213`) is a new device key for the same computer; the old one stays in the records. Nothing merges them.
3. **Is the person in?** [C] The `join` op on J, the `admit` op on A, the `revoke-link used` record, and `links.json` on the maker are four writes on two devices with no transaction; "counted" needs admit-before-join in each reader's order (II.3).
4. **The secret.** [C] Config, `secretbefore`, memory `ws.secret`, memory `drawn`, lockboxes in removal records, the settings entry (rewritten "every few minutes"), the hash in every outstanding link. Reconciled by `applySecret`/`secretChanged`; the settings entry by `noteNow`/`take` (→ hand-off); links never (a link made before a rotation keeps the old hash).
5. **The genesis.** [C] Config pin, genesis record(s), each link's grant, `beginnings.json`, the settings entry. A pin with no matching record = "awaits", mended by nothing. A link/pin mismatch is read as a claim (I.3c).
6. **Owner / writer.** [C] `policy.owner` (chain + tail), owner at chain end, `possibleOwners`; writer derived from checkpoints only. They differ while a handover is unplaced (II.7 of the sub-map, `checkpointing.ts:311-345`).
7. **Link state.** [C] `revoke-link` records, config `kuraa.revokedlinks`, policy `unlink`, `links.json`, announced topics. Reconciled at `identity.ts:1790-1794`, `unlinkStale`.
8. **Removal intent.** [C] `retired` (memory, per workspace) vs `revoked.json` (no such field): a retried or cross-workspace revocation rotates the secret although "not lost" was chosen (III.a).
9. **Who reads a space.** [C] Policy vs lockbox recipients in `space-keys.json`; reconciled only when a reader's device next runs `prepare`.
10. **Server holds the workspace.** [C] The app reads it from the policy (`hub-servers.ts:140`); the server's own list and folder are separate and may be empty (I.4).
11. **Records cache.** [C] `records.json` vs in-memory cache keyed on mtime+size; records that fail verification at read are dropped and the next write makes that permanent (`recordStore.ts:141`).

## B. Paths that differ without a visible reason

1. **Four ways for a device to get in, four mechanisms** [C]: link (admit + join ops, welcome carries the secret); second device (settings entry carries secret + records, proof by hello, no ops); backup copy (no peer at all); server (link, but handed over a separate DHT protocol, answered before it is done). Only servers keep their device key across a retry and mark a join under way.
2. **Who may admit** [C]: a stranger by link only by a device of someone who could have made it; a server only by the owner's device; a person's second device by any member device at all.
3. **A device let in by a non-maker is held back** until a third device confirms (0670 in the comments), but one let in by the maker or a server is not; a second device copied from a holder is not either.
4. **Removal kinds** [C] (III.B): own device = `revoke-key` (reversible) only where the identity key is on this computer, else a permanent `drop` — same dialog; another's device = `drop`; person and server = `revoke`; server "for good" = `drop`.
5. **"Not lost" rotates the secret or not** depending on route and on which workspace (III.B2); **"lost" closes links** in one workspace or all depending on route (III.B3).
6. **Leaving** [C]: the page's Leave is `removePerson(self)` with no delivery wait; fork/goOnIn use `leave()` with `reachedSince`; removing the workspace from the device says nothing to the workspace at all.
7. **Changing the genesis** [C]: a tidy keeps id and secret and is followed automatically; a claim keeps the id, changes the secret, and must be joined by link — but both look the same to a link check (I.3c).
8. **Explicit 1 s link close** after device/server removal, none after person removal (III.B5).
9. **Server copy on removal**: page text says deleted, route comment says kept (III.d).
10. **Join failure cleanup** [C]: `rm` of the folder on a thrown error, nothing on process death (person's device); a sweep at start (server).

## C. Crash windows (ordered pairs; stop between them)

| # | After | Before | Left behind | Resumed by | |
|---|---|---|---|---|---|
| 1 | A: `admit` op + link used (`admission.ts:158-166`) | J: listed in hub (`hub-joins.ts:302`) — spans the whole first copy | A: link spent, J's signing key admitted, maybe a dead device key in People. J: unlisted folder. Retry = new device key → "the link was used, or revoked" | nothing | C (ghost device S) |
| 2 | Founder: id+secret in config (`node.ts:561`) | genesis stored and pinned (`node.ts:574`) | a shared workspace with no policy, owner or writer, for good | nothing (`ensureGenesis` only on the founding run) | C |
| 3 | `goOnIn`: `leave()` + `leaveFor` (`syncing.ts:148-155`) | welcome's `adopt` | out of the old workspace; no secret; pin = other genesis. Next `start` (also the `finally` after a mere 120 s timeout) draws a **new workspace id** for the folder | nothing | C by reading; not run |
| 4 | J: secret adopted, records taken (`welcomes.ts:208-215`) | `join` op stored (`:224`), or it failed quietly | J holds secret and (later) files, is in no policy; nothing remakes the join after restart | nothing (`waiting` is memory) | C |
| 5 | J: `join` stored locally | sent (`membersChanged`, not awaited) | join only on J; A's 10-min memory expires | digest gossip at next hello — if anyone lets J in: J proves itself with `joinedLink` + `joinedProof` → `byLink` → a one-person link is "used" | S |
| 6 | Server answered `joining` (4 s) | its join finished | owner told it worked; server may hold nothing; link spent; mark swept at restart | nothing (no stored pending add) | C steps, S outcome |
| 7 | Owner: `askServer` timed out, link revoked (`hub-servers.ts:120`) | — while the server did get the request | server joining by a link just revoked | nothing | S |
| 8 | Copy: `signs`/`vouch` of new device key shown to a holder | copy listed | ghost device; orphan folder | nothing | S |
| 9 | Remover: `revoked.json` written | `revoke-key` record made | retried at start **with a new secret** (retired flag lost) | `syncPerson` | C |
| 10 | Remover: revoke/drop stored | `closeLinks` | links the removed one joined by stay open | nothing, unless marked lost | C |
| 11 | Self-removal stored (Leave, sign-out) | delivered to anyone | at next start the node closes before the transport starts, records already marked told: never delivered; others keep the person/device in, old secret | nothing | C by order; not run |
| 12 | M2: swarm remade for the new secret (`gossip.ts:396`) | removal records sent on its links (`:416-422`) | delivery depends on redial + digest | digest gossip | S |
| 13 | `makeOwner`: `takeTerm` checkpoint | handover op (person declines the prompt) | the primary device has moved here | nothing | C |
| 14 | Fork: `leave()` | `forkUnder`; or `letGoOfPolicy` → `found` | out, no claim; or no policy, no pin | nothing | C steps |
| 15 | `recognise`: removal op | `continues` record | rerun refused; never written | nothing | C |
| 16 | Tidy on the writer | devices still behind make ops | their ops get `wait`, are not stored: lost. Unused links dead | nothing | C mechanics, S loss |
| 17 | Any record stored | checkpoint | unsettled tail | timer (memory, unref'd) → `orderChanged()` at next start on the writer | C |
| 18 | `records.json` unparseable / a record fails verification | — | file set aside as `.damaged-<ms>`, read as empty; or the record silently dropped; pin stays → "awaits" | peers re-offer what they hold; a sole device has nothing | C |
| 19 | J let in by a non-maker (held back, config) | a third device with an identical records digest is met | J gives its only peer nothing | `confirmHeld` on a later hello | C mechanics; how long S |
| 20 | Put-back: ref struck from `returned.json` after first round | later merges refuse more | later refused work not put back; a rejoin in a new folder has no `returned.json` at all | nothing | S |

## D. Things only one particular device can do

| Act | Who | When it is gone for good |
|---|---|---|
| Settle (place) any change; tidy; hand over ownership | the writer ("primary device"), one signing key | the owner's identity must revoke its key from elsewhere, then a person presses "Make this the primary device" (automatic only if exactly one owner device is left); no owner identity → claim |
| Become writer after a handover | a person at one of the new owner's devices (if they have ≥2) | workspace "needs a primary device" indefinitely |
| Admit a server | a device of the owner, online in the 120 s window | claim |
| Admit by a link | a device of someone who could have made it (an admin of its group; the owner for admin links) | link useless though valid; joiner told "No device that can let you in was online" |
| Finish a hand-back or place-by-link | the device whose `links.json` holds it | new link |
| Revoke your own device reversibly | the computer holding the identity key (or the account server) | falls back to a permanent `drop`, said only afterwards |
| Remove a server; make/unmake admins | owner | claim |
| Give a space key to a new device or reader; rotate it | a reader's device that opens the head, online after the newcomer's X-Wing statement is on record | recovery key only |
| Say an open space's cutoff | a reader's device holding that space | the removed one's work there waits for ever |
| Re-say a revocation with its cutoff | the device holding `revoked.json` | not re-said (except lost ones) |
| Confirm a held-back admitter | any *third* device | in a two-device meeting the joiner withholds its work |
| Retry a server's join | nobody: the link is in no store | add again |
| Write the first genesis | the founding run of the founding device | never written (C2) |

## E. Memory-only state a later step needs; Node vs Bare

**Memory only** [C]: `Admission.letIn` (10 min re-welcome) and `admitting` queue; `Welcomes.waiting` (the join to remake), `joinedIn`, `welcoming` parts; `HubJoins.joins`/`reserved`/`joiningWorkspaces`/`copying` (a join under way exists nowhere on a person's disk); `Paired` pending server joins; the join's `welcomes` queue and timers (120 s, 8 s refusal grace, 20 s, 5 s); `NodeMembership.removedKeys`/`comingBack`/`lettingGo`/`recordsAwaited` (gates checkpoint writing 60 s)/`historyAwaited` (10 min / 20 s quiet); `Identity.retired`, `unapplied`, `agreed`; `WorkspaceSecret.drawn`; `Checkpointing.timer`/`written`/`writing`; `Gossip.toldSigs`/`asks`; `PolicyWaiting` (gives up after 60 min, forgotten at restart); `Reacting.lostSaid`; `Hearing.turnedAway`/`weighing`; Hyperswarm bans; `node.leaving`.

**Timers that carry a guarantee** [C]: bye then close after 100 ms (`hearing.ts:170-174`); removed device told then closed after 1 s (`nodeMembership.ts:26, 242`; `members.ts:347`); server answer then `socket.end()` after 200 ms (`serverAdd.ts:304`); link not let in closed after 60 s / 15 s on a server (`node.ts:59, 72, 1086-1093`). All are "send, then hope": `link.send` has no acknowledgement (`link.ts:805-807`) and `link.close()` destroys the connection without draining (`link.ts:1263-1272`). Most are `unref`'d.

**Node vs Bare** [C]: no runtime branch on any join/leave/policy path. The only Bare-specific code in `peers/`: `ChannelStream` (`link.ts:27-48`: Bare's streams take read/write/destroy only as methods — "a read never ended… a phone's first copy, waiting for ever" per its comment); `packs.ts:76, 131` (a duplex's async iterator does not end under Bare; no `isPaused`); `tcp.ts:26-30` (listen address); `letGo.ts:177` (realpath); OPAQUE without WebAssembly (`opaque.ts`, `pairing.ts:29` → hand-off). So every close/end/drain difference between the runtimes lands in code that assumes "sent = delivered" and "close = the other side saw the last message". **[S]** that these differ in practice; not run. `Away.suspend` closes every link at once (`away.ts:59`), which is the phone's normal life: any of the windows in C can be opened by backgrounding.

**Platform** [C]: `records.json` and the other atomic writes fsync the file; the directory is fsynced only on linux/android (`write-whole.ts:104-110`), not macOS/iOS.

## F. Races

| Race | Resolution | |
|---|---|---|
| Two joiners, one one-person link, same admitter | serialised (`oneAtATime`, `admission.ts:57-61`) | C |
| Two joiners, one one-person link, **two admitters** | both admit and both mark it used; the policy counts one join per one-person link; the other joiner has a copy and the secret and is not in (told only if `removed()` lists it at `welcomes.ts:231`, which needs its key *out*, not merely not in) | C mechanics, S outcome |
| Joiner reconnects mid-admission | `letIn` 10 min + `justLetIn`; closed link → "its connection closed", nothing used (`admission.ts:194`) | C |
| Same device dials twice at once (each end dialling) | second proof waits for the first's weighing (`hearing.ts:176-182, 362-366`) | C |
| Two devices change policy at once | both kept; deterministic order by rank; loser is a "clash" with Make it again | C |
| Admit and join vs a removal of the admitter or a link revoke | order ranks removals after operations; a join whose admit falls after an unlink does not count; the person finds out when their work is refused | S |
| Two writers (same owner) | branch rule (signed-out last, most appointments, longest, least id), silent re-placing | C |
| Two writers (different owners) | `dispute`, shown, not resolved | C |
| Two handovers | second refused (`n`); a link's pre-signed one lost silently | C |
| Two tidies | one wins by rule; everything made under the other is dropped | C |
| Two removers | each draws a secret; last counted removal wins; cutoffs unioned | C |
| Removal vs unsent commit | cut, or waits on an absent cutoff commit; put back only if the same device returns in the same folder | C |
| Rotation of a space key vs a write | several heads merged later; a write may still be sealed for the removed reader until the writer holds the removal | C |
| Checkpoint vs a tail the writer has not fully got | "settles" only up to the first entry naming a record not held; a local provisional order can differ from the placed one, so what counted locally can stop counting | C |
| Hub: join vs copy of the same workspace | `joiningWorkspaces` (memory) → 409 | C |
| Two processes on one state dir | no cross-process lock seen on `records.json` (per-file turns are in-process) | S |
| Owner's `add` times out and revokes vs server already joining | not resolved | S |

## Not read, or read only in part

`gate.ts`, `transfer.ts`, `nodeTransport.ts`, `nodeHistory.ts`, `away.ts`, `bringing.ts`, `who.ts`, `kel.ts` (only through callers); `sealedPacks.ts`/`sealedRefs.ts` beyond keys and chains; `createNow` in `hub.ts`; `claimOf`; the server's deletion of a removed copy; the settings store and pairing (hand-off). Nothing in this file was executed.


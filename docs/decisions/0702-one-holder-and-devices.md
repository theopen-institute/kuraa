# 0702 · One holder and devices: the identity audit of 2026-12-13, and the model it leads to

Follows [0453](0453-identity-review-of-2026-12-07.md) and [0473](0473-the-second-identity-review.md). Changes
[0170](0170-signing-in-to-a-server-from-a-browser.md) and [0174](0174-keys-a-server-holds-change-no-one.md) (no browser
seats for identities kept by their person), [0454](0454-one-place-holds-your-identity.md) (no copies of the identity's
key; witnesses removed), [0583](0583-a-browser-opens-your-workspaces-itself.md),
[0587](0587-a-credential-copied-to-a-seat-from-your-computers.md) and [0467](0467-a-seat-asks-your-computers-for-your-workspaces.md)
(undone), and [0611](0611-server-held-identities.md)/[0643](0643-passkeys-not-passwords.md) (the server signs; it lends
no key). Keeps [0110](0110-the-owner-reads-everything.md): a workspace's servers read it.

**Status: accepted (2026-12-13); nothing built yet. Each step below is a merge of its own, marked here as it is built.**

## What was asked, and decided

The owner asked for *"a comprehensive code audit of Kuraa's identity system"*. A first pass, scoped to what changed
since 0473, was set aside: *"Review everything, as if this is a completely fresh audit with no prior knowledge."* Four
readers then read the identity code layer by layer (keys and the identity's life; who is in a workspace; devices,
settings and servers in the app; the server and its pages), without the earlier reviews; every high finding below was
read end to end again in the code before it was written here.

On the findings, the owner decided, in turn:

- *"I am okay constraining browser-based functionality for self-managed identities, with fuller functionality for
  server-managed identities."*
- *"Users with server-managed identities implicitly trust the server, but users with self-managed identities should
  need to trust the server as little as possible (balancing privacy vs functionality/convenience)."*
- *"I want to avoid things like voting. Individuals decide about their own data."*
- *"For now, it's much simpler to just assume that servers are trusted by the workspace owner, which means all content
  is stored there. If we want trustless servers, it seems clear that implementing encryption will be necessary."*
- Of keeping browser seats for self-managed identities, as a key a server holds that only edits: *"Browser seats are an
  unnecessary complication, and individuals who want remote access can use server-managed identities."*

## What the audit found

Read at 112788430. *Found twice* marks a finding two readers made apart.

### Why so many, after two reviews

What was found sits almost all where two ways of keeping an identity meet: a holder, a device vouched for, a seat, a
browser's present key, a browser-only identity, a server account, a move, a recovery, the records of a lost identity
(0686–0689). Each works on its own; their joins do not. Four causes run through them:

1. **A vouch does not say what kind of key it is for.** A computer's key and a browser's present key are vouched for
   with the same signed text; that a server holds a key is a mark beside it that can be missing.
2. **No device knows the identity's latest state.** Each decides on what has reached it, comparing logs by length or
   prefix; witnesses were added to settle the forks that follow, and each review since has found a hole in them.
3. **Devices act on their own on other people's records**: carrying spaces over, revoking keys in a dispute, giving up
   the identity to a move, joining what a server hands out.
4. **Limits are the workspace's, not each signer's**: one person filling them stops everyone.

### High

- **H1 · Approving a sign-in on any server gives that server what your computers have.** The identity vouches,
  unmarked and bound to no server, for whatever present key the server names (`http.ts`, `/api/person/server/approve`);
  that key is sealed your settings key (`settingsKeys.ts`, `sealedFor`), answered every workspace's entry with its
  secret (`hub-yours.ts`, `answerSeat`), and counted as a device of yours by other servers (`approvals.ts`,
  `deviceWhoCounts`). Any https address will do, and a `kuraa://` link can fill it in.
- **H2 · A recovery line already used forks the identity's log.** `recoverPerson` (`person.ts`) rotates after the log
  the line and this device know, never the workspaces'; an old printout pasted after a recovery makes a second rotation
  at the same place, a dispute nothing then settles, every vouch and revocation refused.
- **H3 · A recovery keeps the thief's keys and can drop the person's.** The keys it keeps are those that count as the
  person now (`knownKeys`), which a thief holding the key decides: theirs listed and ticked, the person's left out after
  a thief's move, none at all in a dispute.
- **H4 · Anyone once lent an account's key can delete the account, and the only recovery key with it** (found twice).
  `Accounts.remove` (`accounts.ts`) takes any log that moves the identity off the keys held there, resolved alone, a
  move by the current key enough; `/key` lends that key to any device with an "act" grant.
- **H5 · An admin can make themselves a reader of others' private spaces** (found twice). Removing someone and signing
  `continues` naming oneself makes every device that may change a space of theirs swap them in by itself
  (`continuity.ts`, `carryOverSpaces`); `mayRecognise` is not asked again there.
- **H6 · One member can freeze the policy, and so never be removed.** `evaluateInOrder` (`judging.ts`) counts every
  operation toward `OPERATIONS_MOST` before asking whose its signer is; a batch over it is refused whole, everywhere.
- **H7 · A removed or stolen device captures whoever opens a link it made.** The joiner counts the link's maker as in
  and never holds its welcome back (`welcomes.ts`); removal closes only the links the person joined by.
- **H8 · A browser-only person's identity key goes to shared computers, and to any box the server names.**
  `approveAsked` (`apps/web/src/auth.ts`) seals the identity's secret for the browser approved, kept in a shared
  computer's tab unsealed; the box comes from the server.
- **H9 · Removing a browser leaves the passkeys and browsers it added signed in** (`web.ts`, `/passkeys/finish`,
  `/approve-here`; `seats.ts`, `browsersRemoved`).

### Medium

- **M1** · An account's approval can be phished: anyone makes an ask naming any identity and a device name of their
  choosing; an "act" grant returns the identity's key; the page says "make a change", and nowhere not to give its code to anyone.
- **M2** · An account is its email: a six-digit passcode adds a passkey; passkeys cannot be listed or removed, and one
  used never ages out; identity and recovery keys lie in `accounts.json` unencrypted.
- **M3** · After a recovery the identity's key is the printed recovery key, marked *only here* (`recoverPerson`).
- **M4** · Logs compared by length and prefix (`holder.ts`, `self.ts`, `approvals.ts`, `importPerson`): a device that
  took a move a recovery undid stays stuck; a longer superseded line pasted replaces the identity and deletes its key.
- **M5** · In a dispute a holder revokes every key of its person (`droppedKeys`), and they count once it settles.
- **M6** · The holder gives its key up to a move it never made, silently (`followLog`, `adoptLog`).
- **M7** · A device whose identity item left the key store believes it holds the identity, and every way back refuses.
- **M8** · Move… back from a server keeps whatever keys the server lists (`account-routes.ts`).
- **M9** · Move-in whose last answer is lost leaves the server and the device each holding; it takes a log not checked
  against the workspaces', and a second account for an identity already kept.
- **M10** · An act through a workspace, for an account-held identity, always fails: the grant is used twice
  (`hub.ts` and `http.ts` both run `accountLentFor`).
- **M11** · An account's copy of your settings is kept once, its secret stale after a device removed as lost.
- **M12** · A dropped admin key still grants invite links in the policy (`judging.ts`, the granter unchecked).
- **M13** · Someone removed rejoins by any open link for anyone, and their cutoff is erased.
- **M14** · A group admin's link admits to the whole workspace.
- **M15** · `founded` records are taken from removed members, shown as fact, up to 2 MB each, counted toward the
  people-records cap.
- **M16** · Anyone on the DHT can stop pairing: three tries an offer, 2048 meeting words, four offers tried.
- **M17** · Approving a browser by a device's word skips 0578's confirmation.
- **M18** · Identity headers are acted on before the Host and token checks (`hub.ts`).

### Low

A `keep` over 1000 keys makes an unreadable move, then a key deleted; pasted keys outlive their request; reading a log
costs its length squared; `rotatedBelow` misses a twin's rotation; 0578 asked before the asker is seen; the recovery
key deletable unasked; *the first approval stands, whole* not whole; given links raced or stuck for 90 days, limits
passed by hand-overs at once; the push relay unauthenticated; bounded maps flushed, an address locked out by anyone,
mail to any address, seats unbounded by a link; which identities a server keeps found out; *don't ask again* letting a
page run commands; a server-held key able to raise `rules`; an old folder permission reusing another's space; the
sign-in code in a URL path.

### Sound

The key log's rules (a rotation over moves, twins, cutoffs for vouches and revocations); every signed text its own,
bound to its workspace, genesis or server; P-256 with low s, Ed25519 canonical; policy operations bound to their
workspace and judged in the base's order; reads enforced on what is sent (`serveGit`, spaces brought, rooms); the
workspace's secret made anew on a removal and never sent to a device out; pairing's OPAQUE; the host API's token, Host
check and CORS; sessions and WebAuthn; key files written whole, the key store never taken for empty.

## The model

### Principles

1. **One holder signs; the identity's key is never copied.** The holder is one device of the person's, or the server
   keeping their account. The key leaves its holder only by Move… (a new key made where it goes, nothing copied), and
   by Move… back from a server, which moves it on at once to a key of the device's own. Nothing else exports, pastes or
   lends it.
2. **Every key is a device's.** A device runs on the person's own hardware, or (for a server-managed identity) on the
   server that holds their identity. There are no seats, no present keys and no held keys: the kind of key no longer
   needs saying, as there is one.
3. **The log is gathered before an identity act.** Recovering, moving, importing and approving first take the
   identity's log from the workspaces and the person's servers, and judge it with what is here as one (`resolve` of
   both); refused where it cannot be had or does not agree. No log is ever judged by its length.
4. **A device acts by itself only on its own person's word.** What another person's record would have it do is put to
   whoever may decide.
5. **Limits are each signer's**, so a flood refuses only its maker's.
6. **Trust is about reading and keeping, never acting.** A server holding a workspace reads and keeps it (0110); no
   server signs as anyone but the people whose identity it keeps.

### Two ways to keep an identity

| | Self-managed | Server-managed (an account) |
|---|---|---|
| Holder | one device of yours | the server |
| Your other devices | vouched for by the holder | vouched for by the server |
| An act needing your identity | done on the holder, after *confirm it is you* (0578) | signed by the server, for the one act its page names, after your passkey |
| A browser | none: the app, on a computer or phone | signs in with your passkey; a device of yours whose key the server keeps |
| Trusting the server | as little as possible: it keeps the workspaces their owner gave it | wholly, by choosing it |
| Between the two | Move… to a server account; Move… back (unchanged) | |

Someone who wants to work from any browser keeps their identity on a server; someone who keeps it themselves uses the
app, on a computer or phone (phones run the app, as first-class hosts).

### What a server knows of a self-managed person

The workspaces their owner gave it, which it reads (0110), and so their device keys as members; the addresses and times
of their devices' syncing; push wake tokens, where a phone asks it to wake others. Never their identity's key, their
settings, their credentials, or the list of their workspaces elsewhere. Every workspace says where it is kept: *"Kept
on* server*, which can read everything in it, Only-you files too."* Servers that do not read need encryption (0073), and
would be opened in the app alone: a page a server sends is the server's to read.

## What goes

- **Browser seats for self-managed identities**: signing in from a browser by the app's approval (0170, its codes as 0172's
  words), the seat's key and its vouch, *Approve a browser* and Settings › You ›
  Add a device › A browser, the device's word for a browser (0473 W3).
- **Browser-held keys**: present keys (0174 step 3), the identity made, sealed and recovered in a browser (`/join`,
  `/recover`, the vault), the identity sealed for another browser (0473 step 6), keys kept for a shared computer's tab
  (0173), the page's quiet signing for its seat.
- **Held keys** (0174): the held vouch, the `held` record, the held checks in judging (rules 14), `browsersRemoved`.
  Not a server joining a workspace as a member, with a key of its own (0099): that stays.
- **Your settings, credentials and workspaces opened from a server** (0583, 0587), and a seat asking your computers
  (0467).
- **Copies of the identity's key**: the `kuraa-id:` line, shown and pasted (`x-kuraa-identity`, `withIdentityLine`), and
  the server's lending (`/key`, `x-kuraa-account-grant`, `withIdentityKey`).
- **Witnesses** (0453 H2, 0454 step 6, 0473): with no copies, a fork needs a stolen holder or server; a recovery
  outweighs any move (as now), and two moves at one place stay a dispute until one. Written up in its step before it
  goes.

## What comes

- **Recovery as one procedure**: the log gathered (principle 3); a recovery key a known rotation revealed refused; the
  keys offered those vouched along the chain kept, to its place, each with who vouched for it and when; the rotation;
  then a move to a key made here, so no printout is the identity's key; your servers told. Marking the recovery key
  saved asks *confirm it is you*. An identity the server made is recovered by the server.
- **The holder tells, and keeps its key**, where it sees a move from its own key it did not make: *Your identity was
  moved from a device you did not approve: recover it now.*
- **The server as holder, wholly**: one signing route, for a stated act (a vouch, a revocation, a name, a request to a
  server), approved by passkey on a page that names it (*Remove iPhone from your devices*), for the app and the browser
  alike; the server a device in its person's settings workspace (their settings in its browsers, kept up to date);
  the devices it vouched for and the keys it revoked kept by it; passkeys listed and removed; account keys encrypted
  at rest, by a key kept apart from the data folder; an account deleted only on a rotation that continues its own log,
  never where it keeps the recovery key; move-in finished once whatever is retried; Move… back keeping only keys this
  device sees as yours.
- **A browser on an account**: it signs in with the account's passkey on the server's page, no code; the server makes
  it a device and vouches for it; removing it from your devices ends it there.
- **Membership**: spaces carried over to a new identity, places given back, keys revoked in a dispute, all as
  proposals to whoever may decide (H5, M5); operations and records counted per signer (H6, M15); a link's maker held
  back like any welcomer, and links a removed device made closed with it (H7); a dropped granter refused (M12); a cutoff
  kept on rejoining (M13); a group's link admitting only to the group (M14); `founded` only from someone who left.
- **Said plainly**: where each workspace is kept, and that its servers read it.

## What is lost

- **A browser without the app, for a self-managed identity**, on any server. They use the app, on a computer or a
  phone, or keep their identity on a server.
- **The identity's line** as a backup or to paste: the recovery key is the backup.
- **Changing your identity on a device that does not hold it**: it says which device does (later, perhaps, asking the
  holder to sign, confirmed there).
- **Browser-only identities and seats there now** (no public use, merit over compatibility): on the release that ends
  them, each is told to move to an account on that server or into the app, and a seat's own copies are let go of.
- **Without witnesses**, someone with a stolen holder's key freezes the identity until its person recovers, where today
  they take it over (M6).

## Order

Each step a worktree and a merge of its own, the wiki's pages (*Working together*, *Servers*, *Workspaces and hubs*,
*Running a host*) said again as each changes what they say.

1. **What cannot be undone, first**: H4 (an account deleted only on a continuing rotation); M6 (the holder tells and
   keeps its key); principle 3 and the recovery procedure (H2, H3, M3, M4).
2. **The server as holder**: the signing route and its page, settings membership, passkeys listed and removed, keys at
   rest, move-in and Move… back (M1, M2, M8–M11); lending removed.
3. **Devices only**: browsers on accounts as devices; seats, present keys, browser identities and held keys removed,
   with the release's telling (H1, H8, H9; M17); the rules version bumped, as held checks leave the policy.
4. **No copies**: the identity's line retired (M18 with it); then witnesses, written up first.
5. **Membership**: H5, H6, H7, M12–M15.
6. **The low findings**, each as its place is touched; M7 and M16 with them.

## Not decided

- Whether a workspace's owner still reads Only-you files (0687), which *individuals decide about their own data* asks
  about.
- A device asking its holder to sign an act, confirmed on the holder.
- Encrypted spaces (0073), for servers that do not read.
- The device key in the key store (0696 step 2).

## Known limits, kept

*Confirm it is you* asks nothing on Linux, on a Mac without a password, or without Windows Hello, and Windows' and
Linux's key stores let any program of the same user read them; where several people use one login it proves the
login, not the person. Commits are judged by the policy as it is now, not as it was when made. A space whose readers
name a group is open to the workspace's admins, who may join any group.

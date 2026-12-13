---
status: done
area: interface
changes: [0205, 0384, 0583, 0661]
---
# 0673 · Every setting said by you

> Amends [0661](0661-what-a-seat-writes-said-by-your-computers.md) (what it leaves: a seat hiding an entry, the unsigned
> `travel:`, `workspace:` and `holder:` entries), [0205](0205-your-settings-kept-in-step.md)'s settings and
> [0384](0384-a-seat-keeps-your-settings.md)/[0583](0583-a-browser-opens-your-workspaces-itself.md)'s seat, which wrote
> them for its page.

**Status: the owner's option B ("Do both option B and the weekly topics", 2026-12-12); built.**

## Where it stood

A seat on a server keeps a copy of your settings' store and writes to it. 0661 had your computers take a credential or a
server only where a computer of yours signed it. Everything else in the store, they took as the store had it:

- **Your settings themselves.** Your name, email, colour, theme, shortcuts, the features for you, the names of your
  keys: `PATCH /hub/api/you` on a seat writes them for its page, unsigned, and so could the seat itself, or its server.
- **What a seat says of itself, and of you.** Whether a credential travels (`travel:<name>`), and your workspaces and who
  holds them (`workspace:`, `holder:`), unsigned: a seat could say a credential no longer travels (each computer then
  forgets the copy it took), or take you out of a workspace.
- **Hiding.** Merged by date, the later winning, a seat could write over any entry with a later date, or take it out of
  the file: what 0661 signs was then not taken, but neither was the computer's own, so it was hidden. And it could put an
  older one of yours back, signed as it was.
- **New kinds.** A kind of setting a later Kuraa adds was taken as written, by anyone.

## What is decided

1. **Every setting a key of yours writes is signed.** A computer signs each setting it changes (`kuraa-settings-said`:
   its key, and the hash of the setting's name, its value as JSON, and the date it is kept at, `kuraa-setting`), kept
   beside the value as `{ value, at, by, sig }`: every kind but the settings key's own entries and what is sealed, which
   carry their own proofs (0655, 0660, 0661). A new kind is signed as it is written, and judged so, with nothing more.
2. **A change in a browser is signed by its present key.** Where your computers sign every setting (point 5), a seat
   writing a change its page asks for (`PATCH /hub/api/you`, a backup added) asks the page's present key (0174) to
   sign it, all of one change at once: the hashes of the settings it changes, listed in each (`batch`), one signature.
   The page signs as it signs any change of the person's (PresentSign: without asking where the passkey was just used,
   else the person confirms "Change your settings, for your computers too"). Not confirmed, nothing is changed. A browser
   signed in with no key of yours (none in the browser) changes it unsigned, kept on the seat, and the seat logs that
   your computers will not take it. Nothing a page kept before is filled in there (`fill`), which would ask as it
   opens.
3. **Your computers take only what a key of yours said** (settingsTaken.ts), judged as each reads, by its own `mine`: a
   setting signed by this computer or one of `mine`, its signature over this name, value and date. A present key is
   vouched for by your identity as any key of yours, unmarked, so it is among `mine` with no check of its own; a seat's
   key is vouched held, and is not. A credential or a server as 0661 says. The settings key's entries as their proofs say
   (a browser's box key, signed by its present key; a new key asked for, 0660). And, unsigned, what a seat says of the
   workspaces it holds (0583): a workspace and its holder sealed by a browser of yours with the settings key, which no
   seat has, never one taken out (null). Everything else a seat writes is not taken.
4. **What a computer took, it keeps.** Each computer keeps the settings it took (beside its keys,
   `settings-taken.json`, with your identity's id: another identity on this computer later takes none of them), and takes the later of the store's, where it takes that, and the one it kept. So a seat that
   writes over a setting, later, unsigned or by a key not yours, or takes it out, hides it from no computer that had it;
   nor does an older one of yours put back win over the later one kept. Where the store has none, or an older one, the
   computer puts the one it kept back, as it was. A later one not taken is never written over: it may be a computer of
   yours this one does not know yet, or a Kuraa from before this.
5. **Entries from before, signed once.** The first computer of yours to run this says in your store since when your
   computers sign every setting (`settings-all-signed`, the time in its value, signed by it:
   `kuraa-settings-all-signed`); each computer keeps the earliest it has seen (in `settings-signed.json`, beside
   0661's). In that pass alone (no time kept here, none said in the store by a computer of yours), it signs again every
   unsigned setting there is, as it is, dated after it: all are from before. Once a time is known, here or in the store,
   no unsigned setting is taken, whatever its date: a seat could date one of its own before the time, under a name none
   of yours has used (a preference never set), where nothing in the merge competes with it, and a computer signing
   everything dated before the time on every pass would sign it as its own. Where no time is known yet, unsigned
   settings are taken. The same now holds for 0661's credentials and servers.
6. **A key of yours removed.** A setting signed by a device since removed (cut or revoked) is no longer taken from the
   store; where a computer kept that same setting, taken while the key was yours, it signs it again as its own, so your
   name is not lost with the laptop that last set it.
7. **Someone who only uses a browser**: nothing changes. Their seat writes as before, unsigned (no computer has said
   since when every setting is signed), and nothing judges it. Their first computer says the time as it first reads the
   store, and takes, and signs again, everything written before.

## Why this way

- **Judged as read, the merge left alone.** The merge must come out the same on every device from the files alone
  (0025), and which keys are yours differs from device to device until each has heard: so who said what is judged as
  each computer reads, as 0655 and 0661 do.
- **Kept here, not chosen in the merge.** The merge could prefer a version signed by a key not held by a server, but a
  seat signs with a fresh key it does not mark held, and only knowing your keys tells it from a new computer of yours;
  and a seat rewrites the file whole, which your computers take as it is (no merge), so nothing in the file survives it.
  Judging the store's commits by who signed them (option b) would have to replay history at each read, attributing a
  merge's changes to its parents. What a computer took is what it can trust, and it is small.
- **One signature a browser change.** A page signs through its seat (WaitingSigner), one message a change; the hashes
  in each setting let each be checked alone, and none the seat adds or changes is.

## What it costs

- **Update your computers together.** A Kuraa from before this writes your settings unsigned. Once one of your computers
  runs this, a change made on one from before is not taken by the others until it runs this too (it stays on that
  one); nor is a change made in a browser through a seat from before this. Your phone counts as a computer: a change made
  in the iPhone app before it has the update stays there. A change a computer from before made offline before the first
  of yours updated, and synced after, is not taken either, though dated before the time: unsigned, it cannot be told
  from a seat's dated back. The same for 0661's credentials and servers.
- **A browser's change may ask for the passkey.** Changing a setting in a browser on a server asks the person to confirm
  with their passkey where it was not used in the last few minutes, as a change to a workspace does (0174).
- Each read of your settings on a computer checks a signature for each setting, and reads what it kept.

## What this leaves

- **A computer new to you** has kept nothing, and reads the times from the store alone until it has seen them (as
  0661): a setting a seat wrote over, unsigned, after the time, is missing there until a key of yours writes it again,
  or another computer of yours finds it taken out and puts it back.
- **What a page signs is what its seat built** (as 0174's changes to a workspace): it signs without asking where its
  passkey was just used, and the hashes do not say what changed. A seat could have a change of its own signed while
  the page waits for one of the person's.
  Showing the page what it signs before it signs was weighed and left (2026-12-12): the seat also sends the page's
  code, so one set on slipping a change in would send a page that shows one thing and signs another. It would stop only
  a seat that changes what it asks for yet leaves the page as it is, which, the two being one program on one machine,
  does not happen. As 0174 says, a seat run against its people while they are signed in is not guarded against; what
  this guards against is one taken over after (its disk, a backup, a later operator), which never holds the page's key.
  Closing it would need the page's code from elsewhere than the seat (an extension carrying Kuraa's code), or only
  computers of yours: a change of direction, not chosen.
- **Your own themes** (0471, step 5) are files beside the settings, not settings: a seat can still add or change one in
  your list. The theme you chose is a setting, and is signed.
- **Browsers** read the seat's copy as it is, checking nothing (0661).
- **What a seat says of your workspaces** is sealed but not signed, as the browser seals it unasked: a seat can still
  put back an entry it once had (a workspace you left, a holder taken off), sealed as it was; it cannot take one out,
  nor make one.

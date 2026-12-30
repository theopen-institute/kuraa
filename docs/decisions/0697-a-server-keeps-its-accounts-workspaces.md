---
status: done
area: servers
changes: [0451, 0456, 0611]
---
# 0697 · A server keeps the workspaces of the people whose identities it keeps

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0920](0920-a-testers-sixth-round.md), [0952](0952-accounts-by-who-and-new-accounts.md) and [1106](1106-small-open-items-the-easy-ones.md).
<!-- /made -->

> Builds on [0611](0611-server-held-identities.md)'s accounts (server control), [0642](0642-people-added-by-a-servers-owner.md)'s
> invitations and allowed domains, and [0638](0638-a-servers-settings-from-the-app.md)'s settings; widens who may hand a
> server a workspace ([0451](0451-a-servers-owner-and-admins.md), [0456](0456-pairing-makes-a-servers-people.md): its
> owner and admins) to its accounts' people, for workspaces they own.

**Status: accepted; built.** Asked for by the owner (2026-12-12): *"Is there a way to give people, either by email or
domain, server access automatically if they use server identity management?"*, then *"I'm asking about server control,
so they can add the server they use for identity management as a sync node for all of the workspaces they own."*, and
*"yes, write it up and build it"* to the proposal below.

## What it was

A server took a workspace only from its owner or an admin, people paired with it by words (0451, 0456). Someone whose
identity it kept (0611) had no role there: Add a server… did not offer it, and a link handed to it was refused. For
their workspaces to be kept there, its owner had to make each of them an admin, which also showed them its settings
and its people.

## What it is now

**A setting, off by default:** *Keep the workspaces of people with accounts*, under Accounts in the server's Settings…
(`accountsKeepWorkspaces`; `--accounts-keep-workspaces` on the command line, with `--accounts`). Who has an account is
decided as before, by the allowed domains and the owner's invitations (0642); this decides what an account gives.

**The server's side.** While it is on, a workspace handed over (`add`) by someone with no role there is taken where the
server keeps their identity and the link for a server was granted by them: the grant is signed by a key the server knows
as theirs, a device of theirs it vouched for (their own signing key, as a device signs a grant) or their identity's own.
A workspace's devices let a server in only by its owner's link (0099), so it is a workspace they own. A link someone
else granted is refused (*that link was made by someone else*). The person gets no role: no settings, no list of people,
nothing else asked. `/auth/api/info` says it (`accounts.keeps.at`: the DHT key the server listens on for workspaces
handed to it), so the app knows where to hand them.

**The app's side** (`hub-accountServer.ts`). On a computer whose person's identity a server keeps, and where that
server says it keeps its accounts' workspaces:

- The server is kept among **Your servers**, with no words typed, marked *keeps your identity* in place of a role
  (`account` in its sealed entry, so every computer of yours shows it). It is not removed from the list while it keeps
  your identity; *New workspaces* unticked hands it no more.
- **Each workspace you own** that syncs here and that it does not hold is handed to it, as Add a server… would: a link
  for a server made here and given to it. Run a minute after your settings open, hourly after, and as you sign in with
  an account, move your identity to one, or take it back. Workspaces you make are offered to it as to any server of
  yours (*Add … when you make a workspace*, ticked).
- **Each once** (`handed`, in the entry): a workspace whose owner took the server out is not handed again, on any of
  your computers; Add a server… still adds it by hand. One it is in already is remembered as handed. A server not
  reached leaves the rest for the next run.
- The setting turned off, or your identity moved back to your own device (Move…): the mark is taken off, nothing is
  handed after, and what it holds stays until you take it out of each workspace, as with any server of yours.

## Why

- **No new trust.** The server already holds the identity's key: it could make a link for a server in any workspace its
  person owns and join by it. Keeping those workspaces asks nothing of the person that keeping their identity did not.
  What it asks of the server is room and bandwidth, so it is the operator's to turn on.
- **Checked before joining, by the grant.** The link says who granted it; the server knows the keys of the people whose
  accounts it keeps, so it refuses a workspace that is not theirs without joining it first. A link that someone else's
  workspace owner made for this server is that owner's to hand over, as owner or admin.
- **Each workspace once**: the owner's taking the server out of a workspace stands, as with any server. Remembered in
  your settings, not on one computer, so another computer of yours does not hand it back.
- **No role**: a role would show the person the server's settings and its people, which an account does not need. The
  server's owner keeps it to themselves and their admins.

## Where this leads

The owner's direction (2026-12-12): *"I'd like to pave the way for using server identity storage as a way to create a
more curated experience for users... This might include automatic/obligatory workspaces, and automatic server access.
This would allow a more central control and resource distribution, more closely mirroring a more traditional
server-centric experience."* Server control (0611) is opt-in, by the person, and stays so; what a server offers the
people who choose it may grow, each step a record of its own and each a setting its owner turns on:

1. **Automatic server access** (this record): the workspaces they own kept there.
2. **Workspaces given** to them as they make their account, by domain or address, and perhaps ones they may not leave
   while their identity is kept there (*obligatory*): a standing invitation the workspace's owner gives the server.
3. **What the server sets for them**: components, settings and limits its owner chooses, as defaults or fixed.

Each keeps what the design rests on: a workspace's members are its owner's and admins' to sign in, its devices check
them, and a person can always take their identity back to a device of their own (0611's Move…), leaving what the server
gave behind.

## Not decided

- **A limit for each account** on what the server keeps, and a way for its owner to see which workspaces came from
  accounts (its workspaces are listed under its Settings…, not by whose they are).
  Partly built in [1106](1106-small-open-items-the-easy-ones.md): its owner sees whose each workspace is; left: a
  limit for each account.
  *Partly built in [0699](0699-what-a-server-sets-for-its-people.md); left: whose each kept workspace is, shown to
  the server's owner.*
- **Workspaces that do not sync** (one made with your settings not kept here) are not handed: handing one would start
  it syncing. Add a server… does it by hand. *Decided against: handing one would start it syncing.*
- **Workspaces given by a rule** (the owner's next question): people with accounts at a domain, or at addresses listed,
  let into a workspace as they make their account, by a standing invitation its owner gives the server. A record of its
  own: that invitation would let whoever runs the server let in anyone. *Done in [0698](0698-workspaces-a-server-gives.md).*

---
status: done
area: servers
---
# 0698 · Workspaces a server gives the people whose identities it keeps

> The second step of [0697](0697-a-server-keeps-its-accounts-workspaces.md)'s *Where this leads*, with the fourth of its
> proposal (an invitation that brings someone from no Kuraa to a workspace). Builds on [0611](0611-server-held-identities.md)'s
> accounts and [0642](0642-people-added-by-a-servers-owner.md)'s invitations; uses invite links for one person each
> ([0112](0112-server-hardening.md), [0121](0121-server-review.md)) without changing what a device checks.

**Status: accepted; built.** Asked for by the owner (2026-12-12): *"I'd like to explore automatically adding workspaces
automatically for certain users or domains when they join a server"*, *"automatic/obligatory workspaces"*, and *"It should
also be possible to send people an invite to create a server-managed identity via email. Somebody could create an
identity before they've even downloaded kuraa, and they would be prompted to download it and follow a link to activate
it with a particular identity."*; then *"yes, merge it and start on 2 and 4"*; and, asked whether the server could reach
people sooner than the app's hourly asking, *"yes, build 1 and 2 with the email nudge, and make a note that this has
implications for push notifications, whenever they're added."*

## What it was

Someone with an account on a server (0611) was in no workspace until a member invited them, one by one. An invitation
to make an account (0642) brought them to the server's page and no further: once the account was made, its link said
*Open Kuraa*, with nothing for someone who had no Kuraa yet, and opened again it failed.

## What it is now

**A workspace given.** In a server's Settings…, under *People with accounts*, its owner or an admin who is also an admin
of a workspace held on this computer gives it: *Give a workspace…*, the workspace, *To addresses at* (domains), *And to
these addresses*, and *They may not leave it*. Each workspace given is listed with whom to, how many links are left and
how many people are joining, with *Stop giving…*.

**By links an admin made.** A server is no admin of a workspace and makes no links for it (0099, 0112). So the admin's
app makes ten links for one person each, as a member, for ninety days, and hands them to the server with the rule
(`give`). The server keeps them in `given.json`, at most fifty waiting, never one handed someone already. Any computer
of the server's owner or an admin that holds the workspace, and may invite to it, hands it more where fewer than five are
left (`give-links`): as soon as they are used (below), and hourly besides.

**A person given it.** The app of someone whose identity the server keeps asks it (`/auth/api/account/given`) as they
sign in to it (or move their identity to it), a minute after the app opens, and hourly after; so someone new, signing in
for the first time, joins what they are given then. It asks as the device: its signing key, one the server
vouched for (`account.devices`), signing the server's key, the account's address and the time (within five minutes). For
each rule that takes the address (its domain, or the address itself), the server answers *in* where its copy of the
workspace has them, else a link, else *waiting* (none left). The link is **bound to that device**: the server keeps the
link's secret and hands a link without it, carrying the link key's proof for that device's signing key alone (`b:` in
the link; `boundTo`, `linkProofFor`). That device joins by it as by any link for one person; any other key cannot, so
a link seen by someone else is of no use to them. A person keeps the link they were handed until they are in; links
that have ended are dropped. The app joins each workspace given once; one the person later leaves, or an admin takes
them out of, is not joined again.

**Told at once, by a question kept open.** Between those times, the app keeps one question open to the server: asked
with `wait` and `since` (a digest of the answer it last had), the server holds its answer until it would say something
else (a workspace given them, or no longer; links handed once none were left), or for at most twenty minutes, then
answers, and the app asks again. So a workspace given reaches every signed-in computer within seconds. Over the web, the
answer's status is sent at once and a space every 25 seconds while it is held (JSON allows them before it), so a proxy
in front of the server (nginx drops one silent for 60 seconds) does not cut it; the app asks for fifteen minutes at a
time. An admin's computer that holds a workspace given keeps the same question open over its pairing (`given` with
`wait`, the server keeping that connection open as long), answered as links are used, so it hands more at once: someone
told *waiting* gets in within seconds where such a computer is on. Neither is kept while the computer saves its battery
or data (0389), the hourly asking left for then; after a failure, asked again later (one, five, fifteen minutes, an
hour). One idle connection for each signed-in computer is what it costs the server.

**Told by mail.** Given to addresses newly (a workspace given, or given again to more), each person with an account
there whose address it now takes, and who is not in it already, is mailed: *Ada gave you Notes, a workspace on Ours;
open Kuraa, which joins it as soon as it is signed in to Ours* (and, kept, that they stay in it while Ours keeps their
identity), at most one mail a minute to an address, as any. Someone invited with it learns it from their invitation.

**They may not leave it.** For a workspace given as kept, the person's app refuses *Leave* (409, *it is kept by …*)
while that server keeps their identity. An admin of the workspace can still take them out. Taking their identity back to
a device of their own (Move…) ends it.

**Invitations bring them.** *Add a person…* ticks the workspaces given that the person is given besides (their address
added to each rule). The mail says the steps: open the link and make a passkey, which makes the identity on the server
before Kuraa is on the computer; get Kuraa; open the link again and choose *Open Kuraa*, which opens Kuraa's sign-in with
the server's address filled in. The link opened again once the account is made says so, with *Get Kuraa* and *Open
Kuraa*, and keeps working.

## Why

- **No change to what a device checks.** A device lets a server's word count only for a link for one person (0112), and
  a person in by a link the link key's word (0121). Links an admin made, each for one person, are exactly what a device
  already takes; binding one to a device changes who can present it, not what it says.
- **Bounded by the admin.** Whoever runs the server can give a link to anyone whose address a rule takes, and an account
  at any address it allows. That is the trust an admin hands it, as they would hand a stack of links to a colleague, and
  no more: at most the links handed, each letting one person in as a member, each recorded as the admin's. Stopping takes
  back those not handed.
- **Kept in the app, not by the server.** Membership is the workspace's to say; the server cannot hold someone in. The
  app refusing to leave is the server's owner's wish shown to the person, while they chose server control. Rejoining
  them on their own would override an admin's removal, so it is not done.

## Push notifications, whenever they are added

The question kept open reaches only a computer with Kuraa running: a phone's app is suspended in the background, so it
hears of a workspace given only as it opens, and the mail is what reaches its person meanwhile. A push would wake it.
[0400](0400-waking-a-phone-to-sync.md)'s wake relay already wakes an iPhone by an empty background push, but only for the
devices it syncs with, which tell each other its wake token, and someone given their first workspace syncs with no one
yet. What it would take, when pushes come to this:

- **The phone registers its wake token with its account**, as it asks `/given` (a device the server vouched for, as
  now), and the server wakes it where its answer to that device would change, as it now answers a held question. The
  digest it keeps for each device is what tells it; the same for an admin's phone as links are used.
- **A visible notification, not only a wake**, for a workspace given or an invitation, so its person knows: a push with
  words, which Apple and Google allow without the background budget (0400's twenty minutes between wakes), but which the
  person must allow, asked by the app.
- **Whose push key.** 0400's relay is a server holding the app's push key; a server giving workspaces may not hold it, and
  would then ask one that does, as a workspace's devices do now. Android has no relay yet (0400 is iPhone only).
- **What a push says.** It passes through Apple or Google: the workspace's name, or nothing beyond *something new on
  Ours*, the app asking the server for the rest. 0400's pushes say nothing; a given workspace's should say no more than
  the mail does, and perhaps less.

## Not decided

- **Whom a workspace is given to by role or group** (a workspace's groups), not only as a member.
- **What the server sets for them** (0697's third step): components, settings and limits. *Done in [0699](0699-what-a-server-sets-for-its-people.md).*
- **A server before 0698** answers none of this: its Settings… shows no *Workspaces given*, and the app asks it nothing. *Dropped: nothing before 0702's break (protocol 20) is synced with.*

---
status: done
area: sync
---
# 0383 · A phone keeps a personal backup

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0422](0422-the-personal-backup-a-persons-feature.md) and [0861](0861-a-phones-round-syncs-with-its-backup.md).
<!-- /made -->

> Answers [0257](0257-libgit2-fetches-and-pushes.md)'s *Later: a phone's credentials*, which the owner had left for later on
> 2026-12-04, and part of [0221](0221-a-host-on-phones.md)'s step 9. `PROTOCOL` is unchanged. The run and feature contracts
> are unchanged.

**Status: built.** The phone app keeps a personal backup ([0115](0115-a-personal-backup.md)), as the desktop app does.
The owner, the same day they had left it for later: *"Can you make the personal GitHub backup work not just on the Mac
app. … Possibly mobile too?"* Shown that a phone needs only a token for an https address, which Kuraa already keeps:
*"Do 1 and 2."*

## Why

0257 made libgit2 fetch from and push to backups where there is no git program, so a phone could keep one. What was left
open was how a phone signs in. It has no SSH agent, no `~/.ssh` and no credential helper. 0257 put four ways to the
owner:

1. no backup on a phone;
2. a token given on the phone, kept as that device's setting;
3. a token sealed for your own devices, so each of yours has it;
4. a key the phone makes, its public half given to the git host.

Since then, [0285](0285-a-host-without-the-git-program.md) and [0298](0298-what-the-contracts-gain-so-features-leave-the-core.md)
built ways 2 and 3 for every host. A backup's token, one for each site, is kept with Kuraa's credentials, given to each
fetch and push over https, and allowed to travel to your other computers (`travels: true`, 0206). The phone's hub
already manages its person (`managePerson`) and keeps your settings (`you`). So all the phone lacked was the component.

## What is decided

- **The phone's host loads the personal backup** (`@kuraa/sync-git`, in `phone.ts` beside pandoc). Settings ›
  Components shows it as on a computer: add an address, then give the site's token.
- **An https address with a token.** The token is typed on the phone, or shared from one of your computers that has it
  (**On all your computers**, 0206), and libgit2 signs in with it. libgit2 on Apple's systems speaks https through the
  system's own TLS (SecureTransport, as libgit2-sys builds it), so the system's certificates are trusted. An SSH address
  fails on a phone, as it has no key, and the error says to use https with a token.
- **Under Bare, libgit2's network calls take no callbacks and no AbortSignal** (`repositoryLibgit.ts`, `UNDER_BARE`).
  Until now, a phone had only fetched from devices, by packs (0227), so this was the first time libgit2 fetched or
  pushed under Bare. It crashed the phone's host. Bare's napi segfaults as it lets go of a callback's thread-safe
  function (napi-rs's `thread_finalize_cb`). Its AbortSignal (`bare-abort-controller`) is not one napi-rs can take
  (*Object is not wrapped*). So under Bare:
  - a push's outcome for each ref is read afterwards from the remote-tracking ref, which libgit2 moves to what was
    pushed for each ref the remote took. Any other ref is said not pushed, and the backup then fetches, merges and
    pushes again, as for a push refused because the copy moved;
  - nothing is said of progress;
  - a call that takes too long is no longer waited for, but goes on in libgit2's thread until it ends.

  Under Node, nothing changes.
- **The backup's words lead with https** (`@kuraa/sync-git`): the placeholder is an https address, and the help says to
  give a token once the address is added. On a computer of yours, an SSH address works too, as does your own git
  sign-in for https.

## Bounds

- **It syncs while the app runs.** A save is pushed a few seconds after it becomes a version. It is fetched from every few
  minutes, and on Sync. In the background, iOS suspends the app (0327): a push still waiting goes out in the next
  background round, if one comes, or when the app is next opened. A background round does not yet fetch from the backup.
- **Tried here** under Bare, with libgit2 alone, as the phone runs it (`bare.test.ts`): the phone's hub pushes a save to
  a backup and brings in what another computer pushed there. The backup was a folder: an https site differs only in
  signing in, which `host.test.ts` tries with libgit2 alone (0285). Not yet tried on an iPhone against GitHub.

## Not done here

- **A background round that fetches from the backup** as well as from devices (0327's `round`). Each round has under
  30 seconds, which devices need first. *Done in [0861](0861-a-phones-round-syncs-with-its-backup.md).*
- **A key the phone makes** (way 4), for someone who wants no token.

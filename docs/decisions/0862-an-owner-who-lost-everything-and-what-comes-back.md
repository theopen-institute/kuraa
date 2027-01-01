---
status: done
area: people
changes: [0738, 0753, 0806, 0744]
---
# 0862 · An owner who lost everything, and what comes back

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0919](0919-the-reactions-in-one-place.md), [0924](0924-every-health-line-said-plainly.md), [0979](0979-a-handover-the-identitys-own-act.md) and [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-17); built.** Asked which open items matter most, then to weigh ways to settle
the first (losing every device), the owner chose: *"do steps 1 through 5"*. Step 2, a space only you read recovered
from a member's computer tried by a test, is [0863](0863-a-recovered-copy-waits-for-the-spaces-you-read.md)'s.

## Why

Read against the code, the item was smaller than the open list made it:

- **Your settings from a server** with every computer lost (0806's *Not decided*) was settled by
  [0830](0830-your-servers-carry-your-settings-sealed.md), its record written for it, the item never marked. What is
  left: with no server, a recovery brings your workspaces back from members' devices (0828), never your settings, and
  said nothing of it.
- **An owner who lost every device and their recovery key** ([0738](0738-a-lost-identity-succeeded.md)'s *Not
  decided*): the pieces were there, joined by nothing. Anyone in a workspace may claim it in the owner's place (0753); the
  claimant, its owner then, may invite anyone and give them the owner's role (`makeOwner`). Neither side was told. And
  Settings › You told such an owner to claim it *from a copy anyone in it sends you (Send a copy…)*, which cannot work:
  that copy is the files alone, no history, no records (0701), and a claim needs the workspace's repository, which is
  no longer in the folder either (0700).
- **A workspace your own devices alone keep** (no one else in it, no server, no personal backup) is lost with them,
  recovery key or not: a recovery finds copies only where someone or something else keeps one (0806, 0828). Nothing said
  so.
- **A space only you read** comes back from carriers only by the backup key's X-Wing half (0806 step 4, 0755). An
  identity made before that half was named it only once its person used the recovery key again, though a device that
  still holds the key could name it with nothing asked.

## Decided

1. **The items marked**: 0806's settings item *Settled by 0830*; 0738's item *Settled* here (2).
2. **A claim handed back to its owner.** A claim made in the place of an owner who is not you, and not reclaimed, offers
   while it is yours **Invite Ada back as its owner…** (`HandBackOwner.vue`): in the claim dialog's last step, and in
   People. It makes a link for one person (`createLink` with `owner`), kept on this device as 0738's place link is
   (`IssuedLink.owner`, the owner it hands back); whoever joins by it, as their join counts, is given the places the
   claim kept for the owner (each group, with the same role; each permission and space naming them that you may
   change), then the owner's role (continuity.ts `handBack`, `mayHandBack`; members.ts `givePlacesByLinks`). The claimant
   stays an admin. As with any place link, the claimant decides who it is for as they send it: the dialog asks them to
   be sure first. Settings › You and the owner's page under People say it; the wrong *Send a copy…* advice is gone.
   *Built*, tried by a test (peers-forks.test.ts).
3. **Health says a workspace your own devices alone keep**: no one else in it, no server among its devices or of the
   workspace, no personal backup. A delayed line, the owner's to act on: add a server or a personal backup
   (workspaceHealth.ts). Chosen over warning an owner who is the only admin, which (2) answers. *Built*, tried by a test.
4. **The backup key's X-Wing half named with nothing asked** where the recovery key is still on the device: a carry
   (`backup-xwing-named`, device scope), needed where Settings › You would ask and the key here is the one the log
   names now; it names the half as reading the key to save it does. Where the key is not here, Settings › You asks as
   before. This narrows [0828](0828-one-recovery-pushed-or-pulled.md)'s exception for lockboxes sealed to the X25519 half
   alone to identities whose recovery key is kept off their devices and never used again. *Built*, tried by a test
   (carries.test.ts).
5. **The recovery door says when your settings do not come back**: found, with no settings among it (a member's
   device, or a server that carries none), it says your workspaces come back, your preferences start afresh and your
   credentials are entered again (WelcomeSignIn.vue). *Built*.

## Not decided

- Whether a claim handed back should say so to those who stay (the `founded` record still shows it as made in the
  owner's place, contesting it).
  *Done in [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md): told by whoever is in both.*

## Later

- Your settings for someone with no server: carried sealed by members' devices too (each device then holds each
  colleague's), or pushed to a personal backup and taken from it at the recovery door by its address.
- The hand-back link tried in the app end to end (the claim dialog's step, People), not only by the host's test.

---
status: done
area: people
changes: [0137, 0174, 0709, 0802]
---
# 0870 · A server you sign in to is trusted as your device; what it changes is shown; X25519 sealing goes at 0.33

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0871](0871-nothing-sealed-to-a-box-key.md), [0924](0924-every-health-line-said-plainly.md) and [0948](0948-sign-in-by-situation.md).
<!-- /made -->

> Settles [0137](0137-before-a-public-release.md)'s last item, *a server run against its people while they are signed
> in*, and plans the end of [0802](0802-sealed-to-a-device-for-what-it-is.md)'s *X25519 sealed boxes bind nothing*. Asked
> for by the owner (2026-12-17), from an evaluation: options A1 and A3, and B1 for 0.33. No `PROTOCOL` bump.

**Status: built (1, 2); 3 planned for 0.33, its places marked.**

## What was open

**A server run against its people.** 0137 put it as a page the server serves that asks the browser to sign. Since
[0709](0709-a-servers-keys-open-only-while-you-are-there.md) it is wider than that: the server keeps the keys of a
person's server device (a server they made their device, or one keeping their account's identity) sealed in a vault, and
the vault opens by a secret their passkey gives as they sign in, sent to the server. An honest server forgets it as they
leave. One run against them (its code changed by whoever runs it, or taken over while running) could keep it, and act as
them in every workspace on it from then on, changes to a workspace itself among them where they are an admin or its
owner: 0709 took away 0174's guards, as such a key is a device of theirs. A server that only holds a workspace (no one
signing in to it, no one's device) keeps no key of anyone's, and sealed spaces keep from it what it does not carry for
someone.

**X25519 sealed boxes bind nothing** (0802). What is sealed to a box key (a device, or a backup key, that names no X-Wing
key) carries no purpose, so a host can ask its signer to `open` such a lockbox as a settings key, and be handed a space's
key that [0743](0743-the-keys-in-a-signer-of-their-own.md) keeps in the signer. It needs a host already at fault, on a
device whose signer is apart from it (the desktop app's, the iPhone's, a server's program).

## Decided

1. **The trust is said, and is the model.** Signing in to a server, or making it your device, trusts it as far as a
   computer of yours: it holds your keys while you use it and acts as you, and one run against you could go on doing so.
   That is what any service you sign in to can do, and Kuraa's servers are chosen by the people who use them. The
   sign-in page says it under its first line (*While you use it, … holds your keys and acts as you, as a computer of
   yours would. Sign in only to a server you trust that far.*); making a server your device in the app said it already
   (0702). The wiki's *Servers* says that "while they are away it cannot" holds of an honest server. *Built.*
2. **What a server changes is shown to the owner and admins.** The workspace's Health lists, quietly beneath what is
   wrong, each change to the workspace itself (grant, revoke, rule, permission, space, owner, what the owner reads, a
   space dropped or a file taken out of one, someone let in, sealing) made in the last 30 days by a key whose identity's
   statement names a server (0713), newest first, at most 20: who, from which server, what, when; with what to do where
   one was not theirs (undo it in People, block that server's device). Not a fault in itself: someone who only uses a
   browser changes their workspaces so. The host counts it (`Identity.changesFromServers`, `changesFromServersOf`) with
   the rest of Health. *Built.*
3. **X25519 sealing goes at 0.33.** Then, in both signers (signerCore.ts, core/signer), lockboxes are sealed to X-Wing
   keys alone, and `open` gives the host nothing from a box key; `sealToKey` seals to X-Wing keys alone. A lockbox
   sealed to a box key before is still opened where the key stays in the signer (`lockboxOpen`). Every device names an
   X-Wing key by then (0755), and backup keys are named for X-Wing by 0862's carry; that is to be checked as it is done.
   Each place is marked `TRANSITION(0870, until 0.33)`, so `node scripts/transitions.mjs --due` lists them as 0.33 is
   made. *Planned.* *Changed by [0871](0871-nothing-sealed-to-a-box-key.md): built now, not at 0.33; devices signed in
   with an account name their X-Wing key, and one signed in before is asked to sign in again.*

## Not done

- **Keeping such changes off servers altogether** (0137's *keys held in the browser*, 0174's guards again): changes to
  a workspace itself refused where a server-held key signs them, so a server run against its people could forge edits
  alone. Not now: people who only use a browser could then not run a workspace, and it changes what counts.
- **Keys kept in the browser**, the passkey's secret never sent: the server could no longer work for you while you are
  away (0710), and the page it serves could still misuse them unless something it does not control checks that page.
  *Known limit.*

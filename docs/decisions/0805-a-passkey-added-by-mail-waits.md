---
status: done
area: people
changes: [0643, 0709]
---
# 0805 · A passkey added by mail waits before it opens anything

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0969](0969-the-servers-limits-against-strangers.md).
<!-- /made -->

> Does [0792](0792-what-the-architecture-review-of-15-december-found.md)'s F4. Changes [0643](0643-passkeys-not-passwords.md),
> whose passcode mailed to an account's address added a passkey at once, and [0709](0709-a-servers-keys-open-only-while-you-are-there.md),
> whose server keeping a recovery key let that passkey open the identity at once (*email restores everything*).

**Status: built.** The architecture review of 15 December found that where a server keeps a copy of its accounts' vault
keys by its recovery key (0709), a passcode mailed to an account's address added a passkey that opened the identity at
once: whoever had the mailbox had the identity, and its person learnt of it from a mail that came too late. Its choice:
a passkey added by the address alone waits before it opens anything, while its person is told and can stop it; at once
only where the account has no other passkey to be told by.

## What it is

- **Three days.** A passkey added by a passcode mailed to the account's address (not by a link a device of theirs asked
  for, 0702), where it would open the identity (by the server's copy, or an identity kept from before 0709 in no vault
  yet) and the account has another passkey that does not wait itself, *waits* (`waits` on the passkey, in
  accounts.json): until then it opens nothing (not an app's ask, not a browser's sign-in, not the person's server device)
  and nothing is wrapped for it. Used before its time, the page says until when. Once its time has come, the server's
  copy opens the identity for it, as 0709 has it, and wraps for it as it is first used.
- **At once where there is no one to tell**: an account with no other passkey (none ever made, or every other one waits
  itself), where the mail is all there is. A server with no recovery key is as before: a passkey added by mail opens
  nothing there at all, so it has nothing to wait for.
- **Told:**
  - the address, in the mail that says the passkey was made: when it opens, and how to stop it;
  - the account's other passkeys, at their next use on the server's page (approving an app's ask, signing a browser in
    by *I have an account here*) and at their person's server device's sign-in: the page lists those that wait and asks
    whether to stop them;
  - the person's devices, in Settings › You › *Passkeys*, the list the server gives them: with when it opens.
- **Stopped** (removed from the account, and the address mailed so) by a passkey of the account's that does not wait
  itself, used on the page; by any signed-in session of the person's server device (its page's *Stop it*, without the
  confirmation that adding or removing a passkey asks, as stopping one only takes away); or by removing it from a device
  of theirs (the act approved on the page, as any removal). A passkey that waits stops nothing, not even another that waits.
- **Never pushing out one that opens.** An account keeps twenty passkeys; past that, those that wait go first, the oldest,
  and one more added by mail to an account whose twenty all open is refused. Before, someone with the mailbox could add
  passkey after passkey until the account's own were let go of, and with none left to be told, the next would open at once.
- **An account moved off or recovered from** (0709) hands its server device its passkeys, but not those that wait.

## Why three days

Long enough for a person who reads their mail, or uses Kuraa, every few days to see it; short enough that someone who
lost every passkey and has only their address is back within the week. Those who want no wait at all keep a second
passkey, or turn passkeys by mail off (Settings › You), as 0702 offers.

## What it does not change

Whoever runs the server, and the server's recovery key, still open an account's identity at any time (0709's cost).
An account with no passkey left is restored by mail at once, as before. A passkey added from a device of theirs (a link it
asked for) does not wait.

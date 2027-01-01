---
status: done
area: people
changes: [0400, 0702, 0709, 0805, 0936]
---
# 0969 · The server's limits against strangers: a guess never checked uncounted, a waiting passkey nowhere, reports on the disk

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).
<!-- /made -->

> Changes [0702](0702-one-holder-and-devices.md) (*a full table refuses*: now sized, or kept by network, so that filling it
> costs whoever fills it), [0805](0805-a-passkey-added-by-mail-waits.md) (its wait kept at a server device's sign-in too),
> [0709](0709-a-servers-keys-open-only-while-you-are-there.md) (a new server device's own vault key only for the way it
> was made for), [0936](0936-reports-of-what-went-wrong.md) (reports written to the disk as they come, and printed safely)
> and [0400](0400-waking-a-phone-to-sync.md) (a phone registered only as Apple takes it). From the security audit of
> 2026-12-20, the server's findings S-1 to S-5, all reachable by a stranger, or by someone with a person's mail.

## What was wrong, and what is decided

1. **A passcode guessed without limit once the wrong-passcode count was full (S-1).** A wrong passcode is counted for its
   address, ten a day (0694), in a table of 10,000 addresses that refuses a new one when full (0702). `confirm` compared
   the code first and counted after: where the table was full, the count was refused with *asked too much*, and the
   passcode was neither dropped nor its tries checked, so a stranger who had filled the table (10,000 made-up addresses
   in a day, from many networks) could guess a person's passcode at sixty tries a minute from each /64, and have an account
   at their address or a passkey added to it.
   **Decided:** a passcode whose five tries are spent is dropped before anything is compared, and a wrong try that could
   not be counted for its address is never compared at all: the passcode is dropped and the answer is *asked too much*. The
   count is sized past what can fill it: a wrong try needs a passcode, every passcode is mailed within the server's
   thousand an hour, and an address is counted for a day after its last, so it holds 25,000 (a day's and an hour's
   more) and is never full of others'. The other limits of the server were looked at for the same order: the app's ask
   checks its secret before its code; the mail, tries and reports counts refuse what they cannot count. *Built.*
2. **A passkey added by mail, still in its three days' wait, signed in to its person's server device (S-4).** 0805's wait
   was kept where the passkey opened the identity, not at a server device's sign-in (`/signin/finish`), which trusted
   the server device's keys to refuse a passkey with no wrap. Two server devices hand their keys to any passkey: one made
   before 0709, its keys not sealed yet, which the first passkey with a PRF seals; and one made in the last ten minutes,
   whose own vault key was given to whichever passkey signed in first. From there, the session's confirm and a passkey
   added on its page made a passkey of the account that did not wait, and opened the identity by the server's copy.
   **Decided:** a passkey that waits signs in to no server device, and is refused saying until when, as the account's page
   refuses it; `/confirm` asks for none that waits and refuses one. A new server device's own vault key opens it only for
   the way it was made for: its device's link (`/device/finish`) and its person's account (the account's way in, which
   refuses a waiting passkey first); another passkey signing in in those ten minutes goes the account's way, which asks
   for their fingerprint, face or PIN. *Built.*
3. **Reports held whole in memory, twenty at a time from each address (S-2).** `/reports` read each body whole (16 MiB,
   then a second copy), and counted only how many came in an hour, so a stranger sending many slowly at once could run the
   server, and every server device it carries, out of memory; and 2,000 reports of 16 MiB could fill its disk.
   **Decided:** a report is written to a file in the inbox's folder as it comes (`.coming-…`, 0600), named as kept once
   whole, and taken away if it ends early or is too large; two are received at once from one network and eight in all,
   any more refused at once (503); and the reports kept take at most 1 GiB together beside the 2,000, the oldest let go
   of first. A file a server stopped mid-report left is let go of after an hour. *Built.*
4. **Tables shared by everyone, filled from one /48 (S-3).** Every limit counted an IPv6 address by its /64, and a free
   tunnel broker gives anyone a /48: 65,536 of them. From a few hundred, a stranger could push everyone's passkey
   questions out of the server's table before they were answered (sign-in refused on every try), fill the minute's count
   so that every new visitor was refused, use up the thousand passcodes an hour so that no one got one, and fill the wake
   relay with made-up tokens for good.
   **Decided** (`networks.ts`):
   - An IPv6 address is counted by its /48 too, at about four addresses' worth: sign-in tries 240 a minute from a /48
     (60 from an address or /64), passcodes 30 an hour (10), reports 60 an hour (20). The minute's count keeps one entry
     for each IPv4 address or /48, its /64s within it, so filling it takes 50,000 networks in a minute.
   - Of the thousand passcodes an hour, the last two hundred go only to networks that asked for none that hour: a flood
     from a few dozen networks leaves them to everyone else.
   - Passkeys' questions and apps' asks are kept by the network that asked (an IPv4 address or a /48; a server device's
     own session's by that server device), at most a hundred from one: past that, or past the 10,000 in all, the oldest of
     the asking network's own goes, else of the network holding most. A flood pushes out its own, never a question someone
     elsewhere is answering. An ask let go of has the identity's key it held wiped, as one that ends does.
   - The wake relay takes a new phone's push token only once a push to it is taken by Apple (it says a made-up one is no
     token of the app's), and lets go of a registration neither registered again nor woken for 90 days (a phone registers
     as its app starts). Where Apple cannot be reached, the phone is told to try again (it does, in half an hour).
   The limits' numbers are constants, each with a line saying why it is what it is. *Built.*
5. **`kuraa server reports` inflated a stranger's report without limit and printed it raw (S-5).** The inbox's key is
   public, so anyone could send a report of gzipped zeros that inflated to gigabytes in the admin's command, one with no
   `device` that ended the listing, or one whose text drove the admin's terminal (setting its clipboard, making links).
   **Decided:** a report is unpacked to at most 64 MiB; each field is checked as a report has it (one left out said as
   *not said*, one of the wrong kind left out, a report with no logs or an unknown *why* not opened); and its text is made
   printable as it is opened: new lines and tabs kept, every other control character (C0, C1, a lone carriage return) and
   those that turn text around written as their codes (`\u{1b}`). *Built.*

## What it costs

- A network that is many people behind one IPv6 /48 (a university, a company) signs in at most 240 counted requests a
  minute together, as one behind one IPv4 address does at 60 now.
- A phone's first registration with the wake relay sends it one silent push.
- Reports from more than eight devices at the same moment wait for a minute and are sent again.
- A stranger who holds eight slow reports open keeps reports from being taken while they do (until the request's five
  minutes), but no longer the server's memory.

## Not decided

- **Whether to drop the transitions of 0709 now** (`TRANSITION(0709, until 0.31)` in `serverDevices.ts`, a server device
  made before 0709 sealed by the first passkey with a PRF; and in `accounts.ts`, an account's key kept before 0709). They
  are past their version, but each says to check first that no server keeps one unsealed, which this could not do from
  here: a server device folder under the server's `server-devices/` with no `vault.json`, or an account in
  `accounts.json` whose `key` does not begin `vault1:`. S-4 is closed without dropping them (a waiting passkey reaches
  neither). Dropped, a server device from before 0709 could no longer be sealed by its person's passkeys (they would make
  it again from the app), nor an account's key from before by its first passkey with a PRF. Recommended: the owner checks
  their servers, then they go. *Settled by [0980](0980-transitions-due-at-0-36-dropped.md).*

## Later

- The global passcode limit counted by the domain of the address mailed as well (the audit's suggestion), so that mail to
  one domain does not use up another's. *Decided against in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md): many people share one (Gmail).*
- A report's upload given a time of its own, shorter than Node's five minutes for a request, so that slow senders hold
  the eight places less long. *Done in [1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md).*

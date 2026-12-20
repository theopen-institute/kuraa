---
status: done
area: servers
---
# 0467 · A browser on a server asks your computers for your workspaces

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0534](0534-adding-a-workspace-says-how-it-goes.md), [0702](0702-one-holder-and-devices.md) and [0880](0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-07); built.** It extends
[0376](0376-your-workspaces-on-all-your-computers.md) (your workspaces offered on your other computers) and
[0461](0461-your-workspaces-say-how-far-heard.md), and uses [0174](0174-keys-a-server-holds-change-no-one.md)'s
present keys. It keeps [0454](0454-one-place-holds-your-identity.md)'s rule that nothing sealed in your settings is
held by a server.

A report: *"The 'add workspace from ___' doesn't seem to work on web... works great on mobile though!"* On a phone,
your workspaces on your other computers are offered (**Open “…” here…**, and in Add a workspace). In a browser signed
in to a server (a seat, [0170](0170-signing-in-to-a-server-from-a-browser.md)), none ever were, and nothing said why:

- the list in your settings is sealed (0376; with your settings key since 0454), whose key a seat never has (0376:
  *"no seat or server does"*), so it opened nothing;
- `/hub/api/yours` was the hub owner's alone, and a seat's page is not its hub's owner, so it answered 403 before the
  list mattered.

Shown why, the owner was offered: give the seat the key (a server would then read every workspace you have), say why
on the page, or have the seat ask your computers. *"yes, do the message and option 2"*: say why, and ask.

## Decided

### The seat asks; a computer of yours answers

In the browser, **Ask your other devices…** (under *Your workspaces*, on the page with no workspace and in Add a
workspace) asks your computers connected to the seat through your settings ([0384](0384-a-seat-keeps-your-settings.md))
which workspaces they know of that the seat does not hold. Each that answers sends their names and which of your
computers hold them; the list shows what they said, each with **Copy here…**. Copying one asks again, for that
workspace's entry only (what a copy is made by: its id, secret, genesis, branch, records, and the devices of yours
that hold it), and the seat copies it from them as any device of yours does (0376's `copyFromDevice`, let in by its
vouch, held by a server as 0174 marks it).

- **Confirmed with your passkey.** Each ask is signed by one of your present keys (0174), which only your browser
  holds, unlocked by your passkey: the page shows *Confirm with your passkey* with what is asked (*Ask your other devices
  which workspaces they have*; *Copy “Grant” here from your other devices*), as it does for a change to a workspace.
  Keys opened stay open five minutes, so the copy after the list asks no second time.
- **A computer answers only such an ask** (`Hub.answerSeat`): from a device of yours; signed by a key your identity
  vouched for that no server holds (not marked held); over that device's key (so an ask made for one seat is no other
  device's to send), what is asked, when (within five minutes, the passkey waited for too) and a nonce, answered once.
  So the server, which holds the seat's own key, cannot ask in your name, and a list or entry it saw once it cannot ask
  for again.
- **What it learns.** Asked, the server sees the names of your workspaces your computers answered with, and the entry
  of each you copy: no more than you chose, then. A backup's address (0445) is not sent, nor anything else sealed.
- **On the wire** (`peers/yoursAsk.ts`): `yours` (asked) and `yours-answer` on your settings' control channel, only
  between its devices let in. A device on an older version ignores `yours`; the seat says none answered (*it may run an
  older Kuraa*). Another seat of yours answers that it keeps no list.

### Said why, where it cannot be asked

`GET /hub/api/yours` is open to a seat's page (`mayYours`), and says `ask`: `ask` (not asked since the seat started;
nothing listed), `asked` (the list as they answered, kept in the seat's memory until it stops), or `no-key` (the seat
has no present key of yours: *This browser has no key of yours to confirm with… Sign in here again from the Kuraa
app.*). Under the list, where your computers are asked rather than synced with: *Connected to Laptop.*, or *Not
connected to Laptop (last connected 2 hours ago). Open Kuraa on it to ask.* None of your computers connected, asking
says so before any passkey is asked for. Shown only where your settings know of another device of yours: someone who
only uses a browser sees nothing new.

The workspaces' menu, in such a browser not yet asked, shows **Workspaces on your other devices…**, which opens Add a
workspace, where they are asked; once asked, it offers them as on a computer.

## Not decided

- **A browser with no key of its own but the seat with others' keys** (0174 step 3: approved from another browser
  without its keys opened): the ask waits two minutes for a confirmation this page cannot give, then says *Not
  confirmed with your passkey*. Rare; the page could say so at once if it told the hub it holds no key. *Dropped: present keys and browsers approved without keys are gone since 0702.*
- **Copying from a backup** (0445) on a seat: only from your computers. A seat that copied from your backup would
  need its address and credentials, which stay sealed. *Answered in the item itself: only from your computers.*
- ~~**The list kept across the seat's restarts**: asked again after it stops (a seat stops when unused).~~ Kept, by
  [0649](0649-a-seat-keeps-your-workspaces-listed.md).

## Tests

`packages/host/test/seat-yours.test.ts`: a seat approved from Ada's laptop lists nothing and says `ask`; asked, with
her browser confirming, lists the laptop's *Grant*; copying it asks again and copies it; then offers it no more. An ask
signed by the seat's own key (vouched for, held), by a key no one vouched for, signed for another device, answered
already, or too old: refused by the laptop.

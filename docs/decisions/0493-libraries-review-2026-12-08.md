# 0493 · A library review of the core, 8 December 2026

> Applies the owner's rule, as [0160](0160-dialogs-menus-and-find-from-libraries.md),
> [0162](0162-the-hosts-checks-and-small-parts-from-libraries.md), [0163](0163-legacy-gone-and-libraries.md) and
> [0350](0350-the-reviews-library-rows-weighed.md) did: an established library over code of Kuraa's own, unless what the library
> costs is more than what it saves. The owner asked: *"Is there anything currently being done by our own custom code
> that could be done better with an existing open source library or tool? Especially for complex business logic, I
> want to avoid accumulating tech debt."* And then: *"let's do the other changes you recommended"*.

**Status: built in parts**, on three branches: the client's keys and focus; the host's and the server's; the client's
other rows.

## Taken

- **A letter key is the one typed** (client `keys.ts`, `keyMatches`): the app's own keys matched a letter by its
  physical key first, so ⌃Y on a German keyboard (on the key a US one has Z on) was ⌃Z, and in the file list undid
  where it should have done again (0397), while the editor did again. A letter is now the one the layout types, as
  prosemirror-keymap takes it; the physical key only where what was typed is no letter of A–Z (⌥O typing ø, a layout
  that is not Latin). Not prosemirror-keymap's handler itself: it needs an editor view, and the client's own rules stay
  (Mod either ⌘ or Ctrl, AltGr no shortcut 0136, ⌘\ by the physical key 0168): the rule is one line.
- **What Tab reaches in a dialog is tabbable's** (client `focus.ts`, `focusables`; focus-trap's, 6.5): a selector of
  our own took fields in a disabled fieldset (Who reads, for one who may not change it), so focus went first to one
  that could not take it; and every radio button of a group, and elements hidden by `visibility`. The Tab loop stays
  ours (0160).
- **One lock file, with the boot time** (host `processLock.ts`, for youStore and the server's folder): two locks were
  written apart, and youStore's trusted a process number alone, so after a crash and a restart a number taken by
  another program held the settings store shut. Both now take youStore's way, safe when two take over at once, naming
  the process and when the computer started, as the server's did (0121); a lock without a boot time, from before,
  still holds.
- **Limits on work at once are p-queue's** (host `renders.ts`, `peers/connections.ts`): renders' slots, a limit
  changed as it runs, and dialing hints, three at once and twenty a minute. p-queue 9: 10 does not load on Bare (no
  `DOMException`), so the host stays on 9 until it does or a fill gives it.
- **The server's address of a browser is proxy-addr's** (server `web.ts`): `--trust-proxy` takes addresses, ranges
  and proxy-addr's names (`loopback`, the default), follows a chain of trusted proxies, and refuses at start what is
  none of these (it was taken before, and never matched). Sign-in tries are counted per IPv6 /64, not per address, of
  which anyone has thousands.
- **The server's passing on to seats is http-proxy-3's** (server `web.ts`): requests and WebSockets to a seat's hub;
  our own code only adds the page's meta tag and swaps the cookie for the seat's bearer.
- **One copy each**: git trees read by objectCheck's reader in the libgit repository too (stricter there, the check no
  looser), CRC-32 in the kernel (Bare's zlib filled with it), the pictures' MIME types the kernel's.

## Weighed and not taken

- **proper-lockfile**: it keeps a lock by touching it every few seconds and counts it lost once it misses, which a
  laptop asleep or a phone's app in the background does; it removes a stale lock and makes its own in two steps, the
  race youStore's closes; and graceful-fs and signal-exit are untried on Bare.
- **The hub's workspaces answered in its own process, not passed to their ports**: not yet. Only the hub's proxy uses
  a workspace host's port, but a workspace still opening (0103) holds its request's body on Bare, Hocuspocus would be
  given requests by a server that never listens, and closing that server on Bare is untried. Its way: the relay
  (session `server.ts`) answers a request and an upgrade handed to it, a host the hub keeps listens on no port, the
  hub hands it them; tried by the hub's tests and host-bare's.

- **Autobase for the records devices pass on**: taken for the policy alone, for another reason
  ([0492](0492-the-policy-settled.md)).
- **Kept as they are, for the reasons recorded:** the three-way merge (0247), image cleaning (0108, 0449), the policy,
  keys and identities (0066), fetching and checking git objects between devices (0227, 0136), the session's lead
  (0246), finding devices on the network (0324), the self-update, the panes' layout (0178), Back and Forward (0395).

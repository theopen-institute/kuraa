---
status: in progress
area: process
---
# 0497 · A library review of the core, 8 December 2026

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0512](0512-the-file-tree-on-reka-ui.md).
<!-- /made -->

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

- **A box by something is placed by Floating UI** (feature-ui 0.4's `placeBy`, `@floating-ui/dom`, which reka-ui
  places its menus with already): the page's popovers, the code box and a code's menu, the table menu, the colour and
  alignment menus, the citation picker, each placed by a copy of its own before, once and again on the window's scroll.
  Now each flips and shifts to stay on screen, is kept no taller than the room (`--kuraa-room`), and is placed again
  as its anchor moves, a box it is in scrolls, or it grows. In feature-ui, not `ctx.window`: page-kit stays as it is,
  and editors' plugins, which have no `ctx.window`, reach it; components depend on feature-ui, not on Floating UI.
  0160's comment and code cards keep their own placing no longer, though they stay not modal. annotations' contract
  loses its `place` (the contract is the host's too, which cannot take feature-ui; coding was its one user).
- **What a part asks a host again and again goes through TanStack Query** (0363's rule, kept by those made since):
  your backups, your workspaces as they stand, the pairing code, joining, a block's drawings. `useForApi` takes the hub
  and a pairing source as well as a host, a key that changes, and `enabled`; a part in plain TypeScript (backups) has
  the page's query client given to it. Each answer is kept under what it was asked of, so one from another host no
  longer lands; no ask begins while one is waiting; one answer is shared. They ask at once, not after a first wait,
  and not while the page is hidden.
  *Since [0524](0524-components-read-the-host-through-the-pages-cache.md):* components' parts too, through
  feature-ui's `useForHost` and `useForHostPages` (0.5), the page's one cache given them by feature-ui, not `provide`.
- **"… ago" is Intl.RelativeTimeFormat's**, in the language chosen (0269), the English of before where the platform has
  none (small ICU). Its English changes a little: *1 minute ago*, seconds under a minute, months and years where it
  said *on* a date.
- **The Files… list is reka-ui's Listbox with its filter**: the filter a combobox, the active file told to a screen
  reader and scrolled to. Not reka's way of letting go of the active file when the pointer leaves the list: on a phone
  a lifted finger leaves before the tap is a click, and the tap opened another file.

## Weighed and not taken

- **The file tree on reka-ui's Tree**: its keys are Kuraa's own (choosing as file lists choose, 0150; whole folders'
  rows; ⌥↑ ⌥↓ moving a file, F2, Shift+F10, Delete), and reka's model would mean writing most of the view again, its
  dragging (0161), naming in the row (0310) and touches (0309) with it, for type-ahead, a few lines of `treeKey`, and
  rows drawn only where seen, which waits for a workspace large enough to need it. And the files component would take
  reka-ui on (0350). *Overruled by the owner the same day: the tree is on reka-ui's Tree,
  [0512](0512-the-file-tree-on-reka-ui.md).*

- **proper-lockfile**: it keeps a lock by touching it every few seconds and counts it lost once it misses, which a
  laptop asleep or a phone's app in the background does; it removes a stale lock and makes its own in two steps, the
  race youStore's closes; and graceful-fs and signal-exit are untried on Bare.
- **The hub's workspaces answered in its own process, not passed to their ports**: not yet; built since, as
  [0509](0509-the-hubs-workspaces-in-its-own-process.md), which says how each of these was answered. Only the hub's proxy uses
  a workspace host's port, but a workspace still opening (0103) holds its request's body on Bare, Hocuspocus would be
  given requests by a server that never listens, and closing that server on Bare is untried. Its way: the relay
  (session `server.ts`) answers a request and an upgrade handed to it, a host the hub keeps listens on no port, the
  hub hands it them; tried by the hub's tests and host-bare's.

- **Autobase for the records devices pass on**: taken for the policy alone, for another reason
  ([0504](0504-the-policy-settled.md)).
- **Kept as they are, for the reasons recorded:** the three-way merge (0247), image cleaning (0108, 0449), the policy,
  keys and identities (0066), fetching and checking git objects between devices (0227, 0136), the session's lead
  (0246), finding devices on the network (0324), the self-update, the panes' layout (0178), Back and Forward (0395).

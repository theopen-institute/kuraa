# 0493 · A library review of the core, 8 December 2026

> Applies the owner's rule, as [0160](0160-dialogs-menus-and-find-from-libraries.md),
> [0162](0162-the-hosts-checks-and-small-parts-from-libraries.md), [0163](0163-legacy-gone-and-libraries.md) and
> [0350](0350-the-reviews-library-rows-weighed.md) did: an established library over code of Kuraa's own, unless what the library
> costs is more than what it saves. The owner asked: *"Is there anything currently being done by our own custom code
> that could be done better with an existing open source library or tool? Especially for complex business logic, I
> want to avoid accumulating tech debt."* And then: *"let's do the other changes you recommended"*.

**Status: built in parts.** This branch holds the client's keys and focus; the host's and the client's other rows
follow on branches of their own.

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

## Weighed and not taken

- **Autobase for the records devices pass on**: taken for the policy alone, for another reason
  ([0492](0492-the-policy-settled.md)).
- **Kept as they are, for the reasons recorded:** the three-way merge (0247), image cleaning (0108, 0449), the policy,
  keys and identities (0066), fetching and checking git objects between devices (0227, 0136), the session's lead
  (0246), finding devices on the network (0324), the self-update, the panes' layout (0178), Back and Forward (0395).

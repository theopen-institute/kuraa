---
status: done
area: editor
changes: [0136, 0396]
---
# 0653 · Typed in as it opens

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0717](0717-the-phones-bar-keyboard-and-page.md), [0891](0891-a-testers-fifth-round-typing.md), [1036](1036-the-iphones-page-kept-as-its-host-starts-again.md) and [1100](1100-the-page-starts-as-it-was-left.md).
<!-- /made -->

> Amends [0136](0136-what-a-review-of-the-whole-application-found.md)'s preview (the file shown from disk while the
> document's room connects: read only until then) and [0396](0396-a-formatting-bar-over-the-text.md)'s bar (there once
> the live editor is).

**Status: asked for by the owner (2026-12-11); built.** Of Kuraa in a browser, on a server: *"The formatting bar takes a
really long time to appear (on the website), and you still cannot type until it appears."*

## Where it stood

A document opens in two steps. The file is read from disk and shown at once (the preview), and the document's room is
asked for and joined: the host asked for the room, a WebSocket of its own opened for it (TCP, TLS, the upgrade), signed
in, synced. Only then was the live editor made, and with it the bar, and only then could anything be typed. On this
computer that is a tenth of a second; to a server far away each step is a round trip. Measured here through a delay of
150 ms each way and back: the preview after 0.25 s, the bar and the cursor after 0.85 s; a server across the world over
TLS, longer still. Meanwhile the text was on the screen, the bar not, and keys went nowhere; and when the bar came the
text moved down under it.

## What is decided

1. **The preview can be typed in.** Where the document may be changed and is not a file of lines (code keeps the live
   editor's line editing), the preview is editable: its format's keys and input rules, the base keys, smart punctuation
   as you have it. No undo of its own (undo is the room's), and no feature's part yet (comments and the like come with
   the live editor).
2. **The bar is there with the text.** Over the preview, its format's buttons working on what is typed there; undo and
   redo greyed until the live editor is there. The preview has the room under the bar the live editor has, so nothing
   moves when one takes the other's place.
3. **What was typed goes into the room** as the live editor is made, before it is shown: as it was typed, where the room
   holds what the preview was drawn from (almost always); otherwise merged into what the room holds, as edits a room
   never had are carried (0136, 0025: the format's own merge, else by words; where both changed the same words with
   no merge of the format's own, the room's are kept, as they may be someone's). Only what differs is changed, so the
   room is told only that.
4. **The cursor stays where you were.** If the preview had the focus, the live editor takes it with the cursor where it
   was and the page scrolled as it was, and you go on typing; it does not go to the start of the text, or to where the
   tab was last (0178, 0641).
5. **Left before the room was there** (another document opened in the pane, the tab closed): what was typed is made in
   the room once it is, by a view of it no one sees, and the room is closed after. What the host has not yet taken stays
   in this browser's cache of the room, as any edit does (0136).

## Not done

- **One WebSocket for all of a page's rooms** (Hocuspocus multiplexes): it would cut the wait for the live editor by the
  new connection's round trips (two or three over TLS). Not done here: a room closed by the host (a reseed, a file gone)
  would no longer close the connection, which the page's way back to a room (unauthorized → asked again) leans on, and a
  document open in two panes is in its room twice, which one connection refuses. With 1–4 the wait no longer keeps you
  from typing; worth weighing again if opening still feels slow. *Known limit.*
- **A document opened again under the person** (its room replaced, 0307) has no preview: the keys typed meanwhile are
  still held and typed in as it opens. *Known limit.*
- The test host lets go of a room one second after it is asked for if no one has joined (`dropMs` 1000, for the tests'
  speed): through a delay of 300 ms each way it never opens, asked again forever. Real hosts keep it fifteen minutes.
  *Known limit.*

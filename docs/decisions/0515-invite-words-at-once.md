---
status: done
area: people
changes: [0171]
---
# 0515 · An invite's words at once, each way said

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0518](0518-a-join-copied-from-another.md), [0837](0837-pairing-words-sooner-and-seen-coming.md), [0850](0850-joining-through-the-workspaces-server.md) and [0876](0876-the-invite-and-move-pages-say-less.md).
<!-- /made -->

> Asked by the owner (2026-12-08), of the invite dialog with a link made: *"Can I create the words automatically when
> they click on the invite? Also, this panel should clarify the different purposes of the link and the words (send
> them a link to join later, vs give them these words to join right now)"*.

**Status: built.** It changes how [0171](0171-pairing-words.md) shows an invite link's words in the app; the words,
their protocol and where they are typed are as they were.

## What changes

- **The words come with the link.** **Make the link** makes the link and, at once, its three words (0171's offer,
  `POST /api/pair` with the link). There is no **Show as words** to press first. The offer lasts its ten minutes and
  works once, as before, and leaving the dialog, **Make another** or **Stop** calls it off, as before.
- **Two ways in, each said.** With a link made, the dialog has two parts, each headed by when it serves:
  - *To join later: send them this link*: whom it lets in and until when, where they paste it, the link, and its
    **Share…** and **Copy** beside it (not among the dialog's own buttons any more);
  - *To join right now: read them these words*: that both computers have Kuraa open, where they type them, the words
    and how they stand (waiting, done, expired), with **Stop**. Once stopped, **Show the words** makes a new code.
  - The dialog's own buttons are **Make another** and **Done**.

## Why

The words were a second step few would find, and, shown beneath the link, read as another form of it. They serve a
different moment: the link is for someone not there now (sent, and used whenever they like, until it expires); the
words are for someone joining while you wait, both computers open. Saying so in the headings lets each person choose
without reading 0171.

An offer made for nothing costs little: it is announced on the DHT for at most ten minutes and called off when the
dialog closes. Someone watching the nameplates could spend its tries (0171), but no more than with Show as words; the
link itself is unaffected.

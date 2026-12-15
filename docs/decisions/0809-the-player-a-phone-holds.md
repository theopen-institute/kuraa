---
status: done
area: research
changes: [0254]
---
# 0809 · The player a phone holds

> Changes [0254](0254-read-aloud-and-voices.md)'s player: the voice is no longer always shown in it, but folded under
> a button of its own.

**Status: asked for by the owner (2026-12-15); built.** *"The read aloud bottom bar doesn't fit on mobile devices.
That's where the interface is most important. Streamline it. Voice doesn't need to be always visible, and it will
change only occasionally."* The player was one row: back, play, forward, the ways back to the reading, *Speed* and
*Voice* each named beside its list, the voice's list up to 220px wide, the offers of voices to download, stop. On a
phone it ran past the screen's edge.

## The decision

1. **One row of controls, on every device**: a sentence back, play or pause, a sentence forward, the speed (its list
   alone, *1×*, named for a screen reader and on hover), the voice's button, stop. The same on a computer, no phone of
   its own, as [0221](0221-a-host-on-phones.md) holds of phones; on a touch screen its buttons are a finger's size,
   44px, as the sidebar's ([0318](0318-a-fingers-targets.md)).
2. **The voice is folded under its button.** Pressed, a row opens above the controls with the voice's list, as wide
   as the row lets it, and the voices that could be downloaded (*Kokoro voices: download (200 MB)*); pressed again, it
   folds. While it is folded and a download is offered, a dot on the button says so. Hovering the button names the
   voice read with.
3. **Where a voice could not read, the row opens of itself** ([0785](0785-a-voice-its-account-cannot-use.md)): the
   player says why above it, and another voice is chosen there.
4. **The ways back to the reading** (*Back to the reading*, *Read from the cursor*, [0692](0692-the-cursor-and-the-reading-apart.md))
   stay beside the buttons where the window is wide, and take a line of their own above them where it is narrow
   (under 520px). *Starting…* is said beside the buttons where there is room, and by a dimmed play button where
   there is not, so the row keeps its height as a reading starts.
5. **The page's foot keeps clear of the window's button at the lower left** ([0294](0294-the-page-at-a-phones-width.md)'s,
   which opens the navigation on a phone's width): its panels begin past it. On a touch screen the player's buttons
   stand side by side, their 44px the room between them, so the row (about 280px) fits beside it on a phone.

`read-aloud.spec.ts` checks the row folded and opened, the dot, the row opened by a failure, the player within a
phone's width (375px), its controls one row, clear of the button at the lower left, with a mouse and (in Chromium) with a touch screen.

---
status: done
area: interface
changes: [0653, 0314]
---
# 0717 · The phone's bar, its keyboard, and its page on coming back

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0857](0857-the-iphones-keyboard-and-folds-as-it-starts.md) and [0984](0984-back-from-the-background-without-a-wait.md).
<!-- /made -->

> Amends [0653](0653-typed-in-as-it-opens.md) (its bar over the preview, a computer's alone until now) and
> [0314](0314-the-keyboard-and-the-notch.md) (the page fitted to what the keyboard leaves seen, by the visual viewport).

**Status: asked for by the owner (2026-12-13), from the tester's second round (the rest is
[0714](0714-a-testers-second-round.md)); built, tried in the browser and the iOS Simulator, not yet on a phone.** Three
reports from an iPhone: *the formatting bar still takes a really long time to load*; *the keyboard covers part of the
formatting bar sometimes*; *when you leave the app and come back, it sometimes shows a blank screen*.

## Decided

1. **The phone's bar over the preview.** 0653 made the preview typable and put the bar over it, but the bar it put
   there was a computer's, at the pane's top. On a touch screen the bar is at the foot, above the keyboard
   ([0315](0315-a-formatting-bar-on-touch-screens.md)), and that one waited for the live editor: on a phone, nothing
   until the room had connected. Now the preview, touched, has the foot bar too: its format's buttons working on what
   is typed there, undo and redo greyed until the room's are there.
2. **The live editor keeps it.** As the live editor took over typing from the preview, it took the focus but not the
   touch that raises the bar, so the bar went until the text was touched again, which read as the bar slow to come.
   Typed in by a finger, the live editor's bar is there at once.
3. **The keyboard where it comes to rest.** The page fits itself to what the keyboard leaves seen by the visual
   viewport, looked at again three times in the 0.7 s after each change (since the tester's first round). WebKit's web views still
   sometimes leave it as the keyboard was on its way, its row of suggestions not counted, and the bar partly under the
   keyboard. The iPhone app now says where the keyboard comes to rest, from the system's own notices (as it is about to
   move, and once it has), as a window event (`kuraa-keyboard`, the height it covers); the page takes that over what
   the visual viewport says. A browser says nothing, and the page goes on as before.
4. **The page looked at on coming back.** iOS ends a web view's process for memory while an app is away. Tauri loads
   the page again as it hears so, which may be before the host, paused in the background, answers; the window was
   left blank. Back in front, once the host answers (the app already started it again where it did not), the app
   looks at the page: if there is nothing in it to see or press, or it cannot be asked, it is loaded again, where it
   was. Said in the app's log either way, for a phone's log to tell.

## Tried

- In the browser as a phone (WebKit, touch): the bar over the preview, typed in, kept by the live editor; and the
  keyboard's height as the app says it taken over a visual viewport left partway (`touch.spec.ts`).
- In the iOS Simulator: the page's process ended while the app was in the background, before and after the host
  paused: the page there on coming back; and a page emptied while the app was away, loaded again on coming back. The
  Simulator here has no window to raise its keyboard in, so the keyboard's notices are left to a phone.

## Later

- Tried on a phone: the bar under the keyboard, and the blank page on coming back, as the tester saw them. *Done: the owner's iPhone has had it since, and none of their reports since is about it ([1156](1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md)).*

---
status: done
area: interface
changes: [0557]
---
# 0559 · A theme too hard to read kept as a draft

> Revises [0557](0557-done-says-a-theme-is-not-saved.md) and adds to [0405](0405-a-theme-saved-as-it-changes.md) and
> [0212](0212-theming.md)'s theme check: a change the check refuses only for being hard to read is saved all the same,
> as a draft beside the theme, not in use until it can be read.

**Status: asked for by the owner (2026-12-09); built.** After 0557, the owner: *"Instead of warning, is it possible to
just make sure saves always happen? Why are they being delayed/blocked anyway?"*

## What was there

The theme editor saves as it changes (0405), but only a theme the theme check takes. The check refuses a theme whose
text is too close to its background to read (0212), as a theme in use that cannot be read can leave a person unable to
reach the editor to mend it. So a colour on its way to another, or one chosen on purpose for a while, stopped every
save after it: the editor said *Not saved yet*, and from 0557 Done stayed open to say so. A save the store refused
(its disk, the hub away) was said the same way and never tried again.

## What it is now

- **Hard to read: saved as a draft.** Where the check refuses a theme only for being hard to read, the editor's save
  keeps it as two parts: the theme in use, each scheme that cannot be read put back to the colours saved last for it
  (or left out, where there were none that could be read), and a *draft* beside it holding the unreadable scheme's
  colours as they were chosen. In your settings' store the draft is `draft.json` beside `theme.json` (0471, step 5);
  in a browser without one, a `draft` beside the theme in its list. A theme saved with nothing hard to read has no
  draft: the last one is removed.
- **The theme in use stays readable.** What is chosen and shown, here and on your other devices, is the theme in use.
  The editor shows the draft while it is open, as it shows any change, and says at its foot: *Saved as a draft, not
  in use until it can be read: … Meanwhile the app keeps the colours it could read.*
- **Edit… resumes from the draft.** Settings › You says under a theme that has one: *Its latest colours are kept as a
  draft, not in use until they can be read: … Edit… to change them.* Edit… opens the theme with the draft's colours,
  so nothing chosen is lost by leaving.
- **Only that.** A theme the check refuses for another reason (a file added from disk, a font it cannot take) is
  refused as before, and a theme file added is never kept as a draft.
- **Refused saves tried again.** Where the store refuses a save for anything but the theme itself, the editor tries
  again every 3 seconds while it is open, and says *Not saved yet* meanwhile.
- **Done stops only for that** (revises 0557): a draft is saved, so Done closes; it stays, saying why beside Discard
  changes, only while a save is being refused. A theme editor's `save` may answer `{ id, held }`, `held` saying why a
  draft was kept (`shell.theme-editor` 1.1, unreleased, so folded into it); `unsaved` is called only for saves
  refused.
- **The theme kit** gives the rule to every host: `holdUnreadable(theme, kept)` makes the two parts, `withDraft(theme,
  draft)` puts them together again, and `themeDraftProblem` checks a draft (colour maps of `light` and `dark`, the
  theme's own colour names, each a colour).

---
status: done
area: sync
changes: [0072]
---
# 0317 · History, a feature

> Follows [0313](0313-find-and-replace-a-feature.md) and [0316](0316-the-link-bubble-the-links-components.md): the
> second review of the core (3 December 2026, kept outside the repository), its section 2, round 3, the last of its
> three moves. Interprets the history panel and named versions (M4), [0037](0037-host-safety.md) (an
> outside edit’s copy) and [0072](0072-ranks-devices-and-changes-not-kept.md) (changes not kept).

**Status: built.** The owner: *"yes, go on with history"*.

## Why

The History panel was the core's: its own column beside the document (`HistoryPanel.vue`), the grouping of the host's
saves into editing sessions (`history.ts`), Save version… in the document's menu and the command list, and their
words and CSS. Listing a document's versions and naming one are a component's business; a component from elsewhere
should be able to show the history its own way, or another history altogether.

## What moves, and what stays

`@kuraa/history`, on by default, in Settings › Features as *History*:

- **its panel**, a `side` panel about the document (History under Show in the document's menu): the document's
  versions, newest first, the host's saves grouped into sessions, a version shown in the document's place when chosen;
- **Save version…**, a command about the document, in the document's menu and the command list: a name asked for
  (the document's title and today's date to start with), the version kept as you.

What stays the core's: **showing a version in the document's place** (`PastVersion.vue`, `compare.ts`, `versions.ts`):
reading it as rendered or as its source, comparing it with the document now, and restoring it as an edit. The core
shows other versions there that are not History's: an outside edit's copy kept beside the file (0037), and changes not
kept (0072), from their notices. They need it whether History is on or not, so it is one view, the core's, which a
component asks for.

## What the feature contract gains (feature 4.3, unreleased)

- **`DocumentVersion.subject`**: its message's first line, a named version's name; a save's says the parts it changed.
- **`DocumentService.saveVersion(path, name)`**: keep the document as it is now as a version by name, as you.
- **`DocumentService.onHistory(fn)`**: told when the history may have a version more (a save, a version saved, a merge,
  a restore), to list again.
- **`FeaturePanel.versions`**: a document's panel that stays while a version of it is shown in its place, `path()` the
  document's and `view()` null. Any other document panel closes then, as before.
- **`FeaturePanelContext.showVersion(version | null)`** and **`shownVersion()`**: show a version in the document's place
  (the core's view), or the document again; which one is shown, `onDocument` saying when it changes.
- **A `document` command's `run` is given the open document** (`{ path }`): before, it had to find it some other way.
- **`FeatureContext.notify(text, kind, { document: true })`**: a notice about the open document, gone when another is
  opened (0136), as the core's *Saved version* was. Added at the 0.23.0 candidate, where a browser test found
  History's notice staying.

## What it costs

- History is a side panel now, one of them at a time: opening the Comments or the Outline closes it, where before it
  had a column of its own beside them. At a phone's width it was already a sheet, as side panels are.
- With History off, there is no list of versions and no Save version…; an outside edit's copy and changes not kept are
  still shown, compared and restored from their notices.

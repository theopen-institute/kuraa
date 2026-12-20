---
status: done
area: sync
changes: [0026]
---
# 0922 · A named version is always a commit

> Changes [0026](0026-commit-messages-and-history.md), whose named versions were commits only where something had
> changed since the last save.

**Status: done (2026-12-19), asked for by the owner ("fix the save version bug") after v0.34.0's candidate showed it.**

## What there was

*Save version…* asked the host to commit the document under the name given. The host wrote the document and committed
it, and a commit whose files were as the last commit's was not made: the autosave's rule, that nothing changed means
nothing to save, held for a named version too. So a version named a while after the last edit, once the autosave had
committed that edit, made no commit at all, and the page said *Saved version "…".* all the same: the name was nowhere,
and History did not show it. Seen in app.spec's named-version test on WebKit in v0.34.0's candidate: the edit autosaved,
then no commit named *Checkpoint* (it passed on its retry, the edit still waiting to be saved).

## Decided

- **A named version is a commit of its own, always**, by its name: where the autosave took every edit before it, an
  empty commit (its tree its parent's), so History shows the name at the state it names. Never the last save renamed or
  amended: what other devices have is not rewritten (0026, *Not squashed*). The same in a space's history (0066) and
  onto a branch not checked out; files written beside the document (0082) are committed with it only where they
  changed.
- **No commit made, no "Saved".** Where the host makes none (git busy, saving paused, the device leading the document
  not answering), *Save version…* says the version was not saved and that the edits are kept, rather than *Saved*.

Built: `always` from a named version (`saving.ts`, commitNow) through `commitPaths`, `commitIntoSpace`, `commitToBranch`
and the spaces' `commit` to `commitFiles`, which already made a commit with an unchanged tree where asked (a merge's);
the page's `saveVersion` refuses a reply with no commit. host.test's named version, after an autosave, is a commit of
its own at the same tree.

Mended (2026-12-20): the empty commit was made, but History still did not show it, as a file's history (git's, and
`fileLog`'s like it) leaves out a commit that changed nothing there; app.spec's named-version test failed on WebKit
whenever the autosave came first. A named version now says its document in a trailer of the host's,
`Kuraa-Version-Of: <path>`, and the history route (`http.ts`) adds those of the document's names that the file's log
left out, each above the commit it was made on. host.test reads it there, first, above the save it names.

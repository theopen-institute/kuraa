---
status: done
area: process
changes: [0051, 0228]
---
# 0261 · Release notes written before releasing

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0262](0262-release-notes-shown-in-the-app.md).
<!-- /made -->

Changes [0051](0051-the-app-updates-itself.md) and [0228](0228-against-a-main-that-moves.md) (how a release is made),
where they left a release's notes to GitHub.

**Status: built.** `pnpm release` drafts the notes from what changed since the last release, and stops. The
notes are written from the draft, and the next run releases with them.

The owner, asked after v0.20.0 went out with only a "Full Changelog" link: *"why no release notes for
v0.20.0?"*, and then, about having `pnpm release` draft them: *"yes, have pnpm release draft the notes"*.

## The problem

The Release workflow made the draft release with `gh release create --generate-notes`. GitHub builds those
notes from the pull requests merged since the last tag. Kuraa merges into `main` locally, by merge-to-main
(0228), with no pull requests, so v0.19.1, v0.19.2 and v0.20.0 got nothing but the compare link. Each
release's notes had to be written by hand on GitHub afterwards, and nothing asked for them. That included
the one thing a release must say: that devices on the old version and the new one no longer work together
(`pnpm release` printed a reminder that was easy to miss).

## What is decided

- **The first run of `pnpm release <version>` drafts the notes and stops.** It writes them to
  `release-notes/v<version>.md` in the main checkout (ignored by git), with the commit they were drafted
  for beside them (`v<version>.commit`). Nothing is tagged or pushed.
- **The draft** (`scripts/release-notes.mjs`, also runnable alone: `node scripts/release-notes.mjs
  v0.19.3 v0.20.0`) is made of:
  - **"Update every device"**, when `PROTOCOL` (the peers can't sync) or `ROOM_PROTOCOL` (no live typing
    together, 0246) changed in `peers/link.ts`.
  - **"New"**: the decision records added since the last release, with their titles, and *proposed* or
    *open* where a record says so.
  - **"Changes"**: the first-parent commits' subjects, without "Merge <branch>: ". Merges that say they
    change nothing Kuraa does (the "in parts" refactors, "no change in what the page does", a module
    moved "as it was") are counted on one line.
  - The compare link.

  It is material to write from, not notes to publish: the subjects are written for developers.
- **The first line of the draft marks it as a draft.** A run refuses to release while that line is still
  there, so the notes are always read and written before they are published.
- **The next run releases with the notes.** It puts them in the annotated tag's message, below the
  first line (`Kuraa <version>`). The message is kept verbatim (`--cleanup=verbatim`), so Markdown
  headings, which start with `#`, are not dropped as comments. Once the push succeeds, the files in
  `release-notes/` are removed.
- **Notes written already** can be given with `--notes <file>`: nothing is drafted, and the file is left where
  it is (the release tests give theirs this way).
- **A run that releases a different commit from the one drafted for stops once.** That happens when a newer
  commit has passed CI in the meantime. It lists what that commit adds, so the notes can cover it, and the
  run after that releases.
- **The Release workflow takes the notes from the tag** (its draft job reads the message through GitHub's
  API). A tag with no notes, one made by hand or a lightweight one, falls back to `--generate-notes` as
  before.

## Not done

- Writing the notes for the reader: no script can do that. The draft gives the writer the facts; whoever
  releases turns them into what people installing it need to know. *Decided against: no script can do that.*
- Notes in the updater's `latest.json`, for the app to show: [0262](0262-release-notes-shown-in-the-app.md). *Done in [0262](0262-release-notes-shown-in-the-app.md).*

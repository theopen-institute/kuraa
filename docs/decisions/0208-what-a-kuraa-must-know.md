---
status: done
area: sync
---
# 0208 · What a Kuraa must know to change a workspace

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0975](0975-the-gate-and-commits-bound-to-their-workspace.md).
<!-- /made -->

**Status: built.** A workspace says, in `.kuraa/format.json`, what was written into it that an older Kuraa
would misread. A Kuraa that finds a name there it does not know pauses saving, as it does while git is in the
middle of an operation: edits are kept, and saved once it is updated. The first name is `kuraa-fields`, for
[0207](0207-metadata-across-formats-and-kuraas-own-fields.md)'s renamed fields.

The owner asked: *"do I need a concept of 'patches' to help workspaces update data or settings across version
changes?"* The answer was no to patches that rewrite a workspace, and yes to this marker. Of that: *"Okay, do
that."*

## Why not patches

A patch, in a database's sense, rewrites the data once when the app is updated. That assumes one copy of the
data and one version of the app. A workspace is a git repository shared by people and devices on different
versions. A patch would make commits no one made. Two devices updated on the same day would each make the same
rewrite, to be merged. And it would leave everyone not yet updated unable to read the workspace.

So workspace data is treated as a file format, as it already was in practice (0195's bibliography, 0207's
fields):

- **Every form it was ever written in is read, indefinitely**, brought up to date as it is read.
- **Only the form now is written**, and only where something is being written anyway.

That leaves one gap, which 0207 met: **a Kuraa from before a change does not know it is looking at something
newer.** It finds no `document-id`, and gives a document a second id. It misreads, and says nothing. Devices
already guard against this between themselves (`PROTOCOL` and `MIN_PROTOCOL`, 0038). Workspace files had
nothing.

## What is decided

### The file

```json
{
  "requires": [
    "kuraa-fields"
  ]
}
```

`.kuraa/format.json`, committed, written the same by every device (keys and names in order, as the feature files
are). Each name is one thing written into the workspace that an older Kuraa would misread.

- **Names, not one number.** What one version adds is not what another needs, and a component's are its own.
  This is git's `extensions` beside `repositoryformatversion`, rather than the version alone.
- **The core's names** are in `workspaceFormat.ts` (`CORE_FORMAT`), each with the decision that added it:
  `kuraa-fields` (0207). Lowercase words joined by `-`.
- **A component's names** are in its definition: `workspaceFormat`, each its id, `:` and a name
  (`sets:typed-columns`), checked as it is loaded. The feature contract's minor goes to 2.2.
- **A name is never taken back.** A version that stops writing something still declares it, as it still reads
  what was written.

### Reading it

A host reads the file with git's state (where git is, read before every write), so every place that pauses saving
for git pauses it for this too.

- **Every name known**: nothing changes. A host knows the core's names, and those of every component it has, on
  or off. A component that is off writes nothing, so its data is safe with a host that has it.
- **A name not known**: saving is paused, as while git is in the middle of an operation. People editing are told
  (*"Saving is paused: this workspace has been changed by a newer Kuraa, in ways this one does not know
  (kuraa-later). Your edits are kept, and saved once Kuraa is updated."*). What would write is refused with the
  same words (409). Edits stay in their rooms, and are kept in the rooms folder if the host stops, to be saved by
  the updated Kuraa.
- **A file that cannot be read** (not JSON, a conflict's markers) pauses saving too, as it may say anything, and is
  never written over. Mended, saving starts again.

It is read again when it changes on the disk, when a merge brings a change to it, and when git moves.

### Writing it

A host adds the names it may write (the core's, and those of the components on) **as it opens a workspace it may
change**, when saving starts again there, when another branch is checked out, and when a component that declares
names is turned on. One commit of its own (*"Say what a Kuraa must know to change this workspace:
kuraa-fields"*), only where a name is missing, and never while saving is paused or by a person who may not change
the file. A workspace Kuraa makes (a new one, or a folder made one) has the core's names in its first commit,
*"Initialise workspace"*.

**Before it is needed, not when it is first needed.** Written only when the first `kuraa-` field is committed, the
file would come a moment after what needs it, and an older device could take that first commit alone. Nearly
every workspace gets a `kuraa-document-id` the first time a document is made, so waiting would gain almost
nothing. A host that may write a thing says so first.

This is one commit no one asked for. It is allowed where a patch is not because it only adds one small file,
never rewrites anything, and is the same from every device: two devices adding it at once make the same file, and
merge with no conflict.

**Merged as the union** of the names either side requires (the merge version goes to 7, as merging can now give
another result than before).

## What changes for people

- A workspace opened by this version gains `.kuraa/format.json` in a commit of its own (the file list leaves it
  out, as it does all of `.kuraa/`).
- A device still on an older version finds saving paused there, once it has a version that reads the file. This
  is the release that adds it, so **a device on a version from before 0208 still misreads a newer workspace**, as
  before. The sooner the file is read everywhere, the fewer versions can misread. It goes out with 0207's fields,
  in the same minor release.

## Not decided

- **A person bringing a workspace up to date** (*"Bring this workspace up to date"* in Settings): one commit, by
  them, rewriting what is still written in a form from before (0207's old field names), offered once the file
  shows every device can read the result. Built when a second use for it comes.
- **Saying which version to update to.** The file names what is needed, not which release brought it. The
  message says *a newer Kuraa*. *Known limit.*
- **A page-wide notice** where no document is open: the pause is said in each open document's saving status, and
  in the refusal of anything that would write.
  *Done: the pause is said in the page-wide saving banner ([0044](0044-polish.md)).*

---
status: done
area: components
changes: [0196, 0905]
---
# 0925 · Your components, from a git repository or a zip file

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0944](0944-components-released-on-their-own.md), [0964](0964-looking-for-updates-turned-off-and-the-source-linked.md), [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md), [1147](1147-ten-more-open-questions-tiff-components-and-looking.md) and [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).
<!-- /made -->

**Status: decided by the owner (2026-12-19); built.** The owner: *"Installing and updating from a git repo should be a
primary path for custom components, alongside simple zip uploads. Create a screen for managing one's custom
components."* It builds 0905's *Later* item (a component added from a git repository, its updates approved by hand),
after a tester's report: *"Should be able to add a component from a git repo with automatic updates."*

## What was there

A component from outside Kuraa came only from a folder on the host's computer, already built (0196, step 8: **Add
from a folder…**), copied into the Components folder and loaded at once. Nothing kept where it came from, so nothing
could say a newer version was out, and a newer version of one already added meant removing it, starting the app again
and adding the new one.

## Decided

1. **Three ways in, one way of installing.** A component is added from a **git repository** (its address, a branch,
   and optionally the folder in it that holds the component), from a **zip file** uploaded from the page, or from a
   **folder** on the computer, as before. Each is put in a staging folder first, checked as before (its `package.json`,
   its `kuraa` manifest, `manifestProblem`, its id not taken by another), and only then moved into the Components
   folder and loaded. One that fails is not added, saying why, and leaves nothing behind. *Built.*
2. **The repository holds the built component.** Kuraa installs what is at the branch's tip as it is: the files a
   built component brings (its `dist/`, its manifest), as an author's release branch or tag would hold them. It never
   runs the repository's own install or build scripts on the device: a component already runs with full access once
   added (0091's trust model), and building it would add the whole of its toolchain to that. `node_modules` and `.git`
   are left out, as a folder's are; a link in the repository is not followed or copied. *Built.*
3. **A zip file holds the component at its top, or in its one top folder** (as a code host's *Download ZIP* gives
   it). Its paths are read as names only: one that leaves the folder (`..`, an absolute path) refuses the whole file,
   and it may unpack to at most 512 MB and 20,000 files. A zip file sent from the page is at most 48 MB (64 MB once encoded, the most a request to the host carries). *Built.*
4. **Where it came from is the host's, not the component's.** The host keeps each one's source beside the Components
   folder (`.sources/<id>.json`: the repository's address, branch and folder, and the commit installed; or the zip
   file's name; or the folder), never read from the component itself, so that a component cannot point its own
   updates elsewhere (0905). A private repository is fetched with the sign-in Kuraa keeps for its site, as a
   workspace's personal backup is (0285); an address with none is fetched as git would. *Built.*
5. **Updates are found by themselves and installed when you say.** For a component from a repository, Kuraa looks for
   a newer commit on its branch when the screen opens (at most every ten minutes) and when **Check for updates** is
   pressed. A newer commit whose manifest is sound and whose version is not lower is offered as **Update to
   <version>**; an older version, another id, or a manifest that fails is said, not offered. A component from a zip
   file is updated by **Update from a zip file…** with the new version's file, which must be of the same id. *Built.*
6. **An update takes over when Kuraa starts again.** A module once loaded cannot be unloaded (0196), so the new
   version is put beside the running one (`.updates/<id>`), said as *Updated to <version>: in use when Kuraa starts
   again*, with **Restart Kuraa** where the app restarts itself (0900). As the host starts, before it loads the
   Components folder, each update waiting takes its component's place. A component added for the first time is loaded
   at once, as one from a folder always was. *Built.*
7. **One screen to manage them: Settings › Components › Your components.** It replaces the list *From elsewhere* in
   place (no new section: the owner's rule). Each component says its name, version and id, where it came from (*From
   github.com/you/thing, branch main, at 3f2a91c*; *From a zip file*; *From a folder*; *Named as Kuraa started*), and
   how it stands (up to date and when it was last checked, an update offered, an update waiting for a restart, why it
   is not in use); and offers what can be done with it: **Update**, **Check for updates**, **Update from a zip
   file…**, **Remove**. Beneath, **Add from a git repository…**, **Add from a zip file…** and **Add from a folder…**.
   Only the host's owner sees it, as before. *Built.*

## Later

- **Updated without a restart.** Taking out what one component brought, and putting in its new version's, while the
  host runs (as a component an author is making is loaded again, 0196 step 11) needs the host to keep, for each
  component of the folder, what it brought. Not worth it until restarts are felt. *Known limit.*
- **A tag followed instead of a branch**, and a version chosen from the repository's tags. *Done in [1155](1155-twenty-more-open-questions-web-pages-versions-and-first-words.md).*
- **Told without opening Settings**: an update offered said where the person will see it, and checked for in the
  background. *Done in [1143](1143-ten-more-open-questions-templates-arrows-and-updates.md).*
- **The `kuraa` command** adding, checking and updating components, for a server with no page open on it.
  *Done in [1147](1147-ten-more-open-questions-tiff-components-and-looking.md).*

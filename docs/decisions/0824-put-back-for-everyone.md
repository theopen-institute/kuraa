---
status: done
area: sync
changes: [0821, 0822]
---
# 0824 · Put back for everyone, and the bars tried in a browser

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1120](1120-others-comments-go-with-their-document.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-15), after 0821 to 0823; built.**

## Decided

1. **Put them back for everyone** (built). The bar that tells of many files deleted on another device (0822) has a
   button for it. Each file is written back as the commit before the deletion had it, and committed as a change of the
   person's, so every device has it again; into the space it was in, if one, as `Put back 11 files Bo deleted`.
   - **Who may:** whoever could have deleted them (the owner, 2026-12-15). That is, of those files, only those the
     person may change; the rest stay deleted.
   - A file made again at the path since is left as it is.
   - The notice keeps what it needs for this (its files, the commit that still had them, and their space).
2. **Saving says why a workspace folder taken away stops it** (built; mends 0821 step 2). Saving looked at git's state
   before it looked for the folder. With the folder gone, git's state cannot be read, or reads as paused, so saving
   stopped there, said nothing, and never reached the folder's check. It is asked first now. A test (a document open,
   its folder taken away while typed in, then back) found it.
3. **The bars tried in a browser** (built: `tests/e2e/deletions.spec.ts`, each on a host of its own):
   - **0821's bar:** eleven files deleted on disk, then **Put them back**; deleted again, then **Delete for everyone**.
   - **0822's bar:** another device's deletion of eleven, in the Trash, then **Put them back for everyone**.

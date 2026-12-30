---
status: done
area: servers
changes: [0237, 0272, 0301, 0333, 0368, 0382, 0452, 0705, 0741, 0823, 0968]
---
# 0973 · The rest of the audit closed: kept edits in their space, release workflows held to this repository, lesser gaps

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0978](0978-whose-device-on-a-shelf.md) and [1106](1106-small-open-items-the-easy-ones.md).
<!-- /made -->

> Changes [0823](0823-what-is-kept-found-again.md) (edits kept beside a file gone: into its space),
> [0452](0452-a-release-made-on-green.md), [0272](0272-every-release-from-its-candidate.md) and
> [0237](0237-a-candidate-fixed-out-of-line.md) (a release on green runs main's script, the candidate only read),
> [0368](0368-work-sent-to-a-device-that-can-do-it.md) (a run in part, for someone who only reads, whole lines),
> [0333](0333-manifests-for-kuraas-own-components.md) (Kuraa's own told by where it comes from),
> [0705](0705-every-person-in-a-folder-of-their-own.md) (a disk's `.kuraa/<account>` this account's alone),
> [0301](0301-folders-dropped-large-files-asked-other-kinds-opened.md) (more kinds never opened),
> [0382](0382-a-seat-keeps-its-persons-backup.md) (an address's trailing dot),
> [0741](0741-the-workspace-shown-opened-first.md) (*shown last* noted only with the access code) and
> [0968](0968-the-git-program-runs-nothing-a-repository-names.md) (`du`, `ps`, `tar` by their whole path). From the
> security audit of 2026-12-20, the group left after the others: core-rest M-1, L-1, L-3 and a note; the release
> workflows BR-1 to BR-3; host-http L-1; components-exec L-1 and L-2; peers-authz PA-4; files-git F-4 and F-5.

## Why

- **M-1 (Medium).** A private file's edits not yet saved as the host stopped were kept, at the next start, beside the
  file as `name.unsaved.md` where the file had gone meanwhile (deleted or renamed elsewhere), on the workspace's own
  branch: so text of a space's file was synced to every device of the workspace, whoever may read the space.
- **BR-1, BR-3, BR-2 (release workflows).** `git-native.yml` took any run's id as the builds to publish, whoever made
  it and from what. Jobs holding a token that may write, or the release's secrets, left that token in their checkout
  for every step after. A release on green ran the candidate's own `release.mjs`, so whoever could push a candidate
  branch chose what a release job with the release's secrets ran.
- **host-http L-1.** `?shown=1`, which says which workspace the hub opens first, was noted for any request, without
  the access code.
- **core-rest L-1.** Why a workspace could not open was told in full (its folder's path among it) to anyone the hub
  answered, not only its owner.
- **core-rest L-3.** The access code (`--token`), a server's SMTP address with its password (`--smtp`) and a join link
  could be given only on the command line, where every account of the computer sees them in the list of processes.
- **components-exec L-1.** A component added from a folder, git or a zip took an id of Kuraa's own where its
  `package.json` called itself `@kuraa-writer/…`.
- **PA-4 (Low).** A run asked of another device *in part* ran any piece of a chunk: a member who only reads could have a
  string's text (`system('curl … | sh')` inside `cat("…")`) run as code on a device that runs code for members.
- **F-4 (Low).** On a disk other than the home's, histories went under `<disk>/.kuraa/<account>` whoever had made that
  folder: another account that may write at the disk's top could make it first and read every history put there.
- **F-5 (Low).** On Windows, some kinds run by a handler installed beside were opened (in their app) rather than shown
  in their folder.
- **A note (core-rest-b).** A server device's backup address `https://localhost./…` passed the check for the server's
  own names.
- **`du`, `ps`, `tar`**, started by name on a server, were the last programs not started by their whole path (0968).

## What is decided

1. **Kept edits go into their space** (M-1). The room cache's entry, and the journal's head, say the space a file was
   opened in; at the next start, edits of a file gone are kept beside it *in that space* (committed there, as the
   space's other files are), never on the workspace's own branch. Where no space can be told, or the commit into it
   fails, they stay in the room cache for the next start. *Built.*
2. **The release workflows** (BR-1, BR-3, BR-2). *Built*, not run here (they run on GitHub only): parsed, and
   `actionlint` finds nothing it did not find on main.
   - `git-native.yml` takes a run's builds only where the run is this workflow's own, of this repository, asked by hand
     (`workflow_dispatch`), not of a fork, on a commit of this repository's history (`builds-run.mjs`).
   - Every checkout in a job holding a token that may write, or secrets, keeps no token (`persist-credentials: false`);
     a step that pushes or fetches with it is given it for that command alone.
   - A release on green checks out the default branch and runs its `release.mjs`; the candidate is only read (its
     commits, its notes). `release.mjs --on-green` refuses a candidate that does not start from a commit of origin's
     `main`. How the owner releases does not change.
   - GitHub's settings for releases, set by hand on 2026-12-20 (tag ruleset *Releases*, branch ruleset *main*, the
     `release` environment's branches, Actions' read-only token, secret scanning, private vulnerability reporting):
     said in [Releasing](../wiki/Releasing.md). `SECURITY.md` says how to report a vulnerability (privately, through
     the repository's Security tab).
3. **`?shown=1` is noted only with the access code** (host-http L-1). *Built.*
4. **Why a workspace could not open, in full, for its owner alone** (core-rest L-1): anyone else (a server's hub, a
   request without the access code) is told its kind (*Its folder is gone*, *It could not be opened*, …), never the
   path. *Built.*
5. **Secrets not on the command line** (core-rest L-3). `--token-file`, `--smtp-file` (a file only its account may
   read and write, or `-` for standard input) and `kuraa join -` beside the flags there were; those flags stay, and
   their help and the wiki say they are seen in the list of processes. *Built.*
6. **Kuraa's own told by where it comes from** (components-exec L-1): a component added from a folder, git or a zip
   never takes an id of Kuraa's own, whatever its package calls itself; the catalogue's and the app's own as before.
   *Built.*
7. **A run in part, asked of another device, is whole lines of a chunk** (PA-4), their ends' spaces aside, unless the
   asker's person may change the document: then any piece, as before. *Built.*
8. **A disk's `.kuraa/<account>` used only where it is this account's alone** (F-4): never a link nor another
   account's (one of its own others may open is made its alone); else the history goes beside its person's folder, as
   on a network share. *Built.*
9. **More kinds never opened on Windows** (F-5): `.pyz`, `.pyzw`, `.pyc`, `.jnlp`, `.scf`, `.wsc`, `.xbap`, `.ps1xml`,
   `.psc1`, `.xll`. *Built.*
10. **An address's trailing dot** is taken off before a server device's backup address is weighed. *Built.*
11. **`du`, `ps`, `tar`** are started by their whole path, through the host's `runProgram`. *Built.*

## Not decided

- **components-exec L-2: whose clearing of shared run outputs counts, and who a run is by.** A device's `hidden.json`
  on the code component's shelf makes every device forget its runs of those ids, whoever's device it is and whatever
  their rights to the document; and a run's `by` name is the publisher's text. The fix the audit names (honour a
  device's clearing only for documents its person may change; show `by` as the device's person) needs the component to
  know both, which the host kit does not give it: a point on `DeviceDataShelf` (a device's person, and whether they
  may change a path), so a minor version of `kuraa.host` and its compat declarations, and the host's side reading the
  peers' rules (`node.mayWrite`, `identity.personOf`). Not built: a new point in a published contract is a choice of
  its own. Impact meanwhile: outputs are a cache the next run makes again; the true device is shown beside the name. *Settled by [0978](0978-whose-device-on-a-shelf.md).*
- **F-5's further step**: asking Windows whether a kind is dangerous (`AssocIsDangerous`), and a Mark of the Web on
  files from other devices, need a native call; the list is what is built.

## Later

- The desktop app's own `--join --token` (`desktop.rs`) takes its access code on the command line too: the same
  `--token-file` there. *Done in [1106](1106-small-open-items-the-easy-ones.md).*

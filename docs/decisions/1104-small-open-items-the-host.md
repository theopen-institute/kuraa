---
status: done
area: servers
changes: [0392, 0404, 0492, 0800, 0933, 0946, 0968, 1057]
---
# 1104 · Small open items of the host

> Builds what [0404](0404-status-lists-freed-at-once.md), [0946](0946-file-names-in-the-titles-own-script.md),
> [0968](0968-the-git-program-runs-nothing-a-repository-names.md) and [1057](1057-the-reviews-of-27-december.md) had left for later,
> and of [0392](0392-typing-on-a-notebooks-page.md), [0492](0492-smaller-downloads.md), [0800](0800-a-move-made-in-the-file-browser.md) and
> [0933](0933-a-server-taken-out-joins-again-as-a-new-device.md).

**Status: asked for by the owner (2026-12-29): the list of what the records leave open brought down, what is simple
built. Built.**

## What is decided

1. **A workspace with nothing linked to a site lists its files once for that, not every ten seconds.** This is what
   asked git for the workspace's status every few seconds while nothing was edited (0404): the page asks for its
   banners, and Sites ([0873](0873-a-site-linked-whole.md)) read its links and the
   files for each answer. Measured in development with a document open: ten askings in forty seconds, none with no
   document open. It lists them again only where a site is linked here. *Built* (`components/sites/src/links.ts`).
2. **A device that a workspace says was removed says nothing of its old key as it signs in to a server, or as Kuraa
   Notes asks to be one of its person's devices**, as it does already where it shows four words (1057). *Built.*
3. **A recovery in Settings holds the backup key from the recovery on**, as signing in again and recovering from a
   server do, so a device whose settings' store lost its key takes it from the store (1057). *Built.*
4. **Deleting your keys takes `move-in.json`, `settings-taken.json` and `backup-xwing.json` with them** (1057). None
   holds a secret key; the first holds an account's address and the second your settings. `moves-made.json` and
   `moved-without.json` are no longer written. *Built.*
5. **Where a request to a git site goes is never a repository's own settings' to say** (0968): its `sslVerify`,
   `proxy`, `extraHeader`, `cookieFile` and `curloptResolve`, for one address or for all, and a remote's `proxy`, are
   passed over, and the person's own used. Someone who set one of these in the repository alone sets it in their own
   git settings (`git config --global http.<address>.sslVerify false`). *Built* (`gitProgram.ts`).
6. **`git status` in a terminal shows a workspace's file names in their own script** (0946): `core.quotepath=false`,
   set as the workspace opens. *Built.*
7. **The wiki no longer says that git signs commits with GPG**, which it never has (0968). Whether it should stays the
   owner's to decide, there.
8. **Someone taken out of a workspace and invited back can join it again from their browser on a server.** Their server
   device kept its key for that workspace, which the others refuse. Told by the device that made the link that the key
   is out, it lets go of it and joins as a new device, as a computer does (1040) and a server whose copy it still holds
   (0933). A server whose copy went before 0933 is mended by the same. *Built* (`hub-joins.ts`,
   `serverDeviceProcess.ts`).
9. **What is typed after an emoji reaches a reMarkable where it was typed** (0392). The edit counted an emoji as one
   character and the tablet has two ids for it, so after one a change landed a place early, or took the wrong letter.
   *Built* (`notebookText.ts`); not tried on a tablet.
10. **A document renamed and rewritten outside the app at once is known by the id in its header** (0800, 0182), where
    one file gone had that id and one new file has it: its comments, pictures and links go with it. *Built*
    (`outside-moves.ts`).
11. **A download's file is sent to a browser once** (0492): asked for again, a server answers that it is the same, so
    Mermaid is not downloaded anew by each page. *Built* (`downloads.ts`).

## The list itself

All 962 items were read against the code and the later records. 112 are marked in their records now, as built
since and never marked, settled by what came after, or said twice; 5 were no open items, listed for their headings; 12
are built above. 31 more say what of them is built and what is left. That leaves 833. By a first reading,
372 of them are work, 222 are the owner's to decide, 62 wait for a try on a device, and 175 are known limits
that ask for nothing.

## What it costs

- With a site linked to the workspace, its files are still listed at each asking.
- A repository whose own settings name a proxy is reached with none where the person's git settings name none, even
  where the environment does (`https_proxy`).

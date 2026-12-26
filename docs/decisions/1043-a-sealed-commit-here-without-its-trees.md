---
status: done
area: sync
changes: [0868, 0956]
---
# 1043 · A sealed commit here without its trees stops no fetch, and none is left so

**Status: asked by the owner (2026-12-26: "find and fix the server refusing sealed refs"), built.** Health on the
owner's Mac said the server of App Testing "has been missing some of your work". The server was connected and took
nothing of the Mac's or the iPhone's sealed refs ([0868](0868-sealed-packs-on-refs-of-their-own.md)); its log said, at
every commit made on the Mac:

    sealed refs not fetched from 9489b486…: git has no tree 502f1699…
    a sealed ref of 9489b486… not taken: a part of it is not here yet
    a sealed ref of 9489b486… not taken: a commit of it is not a sealed pack as one is made

## What was found

The server's sealed repository held one commit without all of its trees: a whole pack of the iPhone's key of before
(`3f3b3320…`, its number 120), its first tree there and the tree of its `large` folder not. A fetch from the phone had
broken off between the two: a fetch kept each object as it came, a commit before its trees.

Nothing brought the rest. The phone's chain was made whole again since, so no device served that commit any more
([0956](0956-the-sealed-repository-collected-by-what-is-kept.md): what is served is what is kept). But a commit of the
Mac's chain of before names it as a parent, and the chains of the Mac's and the iPhone's new device keys
([1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md), step 3b) reach that one. So each fetch of those
chains came to it, and:

- looking for the blobs to ask for, the fetch read its trees and failed on the one not there, before asking for
  anything: "git has no tree", and every chain of that fetch "a part of it is not here yet";
- taking a chain, another chain's commit not whole here is passed over (0956) only where its *blobs* are missing: with
  a tree missing it was read as a commit made wrongly, and the chain that reaches it refused;
- serving, the server would have failed on it the same way, for any device asking.

One half-kept commit of a chain no one writes any more stopped the server from taking anything from two devices.

## Decided

1. **A sealed commit whose trees are not all here is a commit whose parts are not here.** One question, asked by every
   reader of a sealed commit's tree (`blobsOf` in `peers/sealedRefs.ts`): on a chain's own line it waits and is asked
   for again, as a missing part is; another chain's is passed over, as one not here is; it is not served. *Built.*
2. **A fetch keeps a commit once its trees are kept.** They come after it on the stream, so it is held until the next
   commit or the end: broken off between them, trees are here and their commit not, which nothing reads. *Built.*

Nothing changes in what is sent, so a device of a release before and one of this sync as before. The half-kept commit
on the server stays until its collection lets go of it; it is passed over meanwhile.

## Tests

`core/host/test/sealed-refs.test.ts`: a server holding another chain's commit and its first tree alone, served by no
one any more, takes both chains from the device that reaches it and serves them on; a fetch broken off at each place
among a commit and its trees leaves no commit without its trees.

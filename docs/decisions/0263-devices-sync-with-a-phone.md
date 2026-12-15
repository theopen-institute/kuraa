---
status: done
area: sync
---
# 0263 · Devices sync with a host under Bare, as on a phone

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0804](0804-git-audited.md).
<!-- /made -->

[0221](0221-a-host-on-phones.md)'s spike ran the host in the iOS Simulator, in a Bare worklet with libgit2 alone
([0260](0260-a-host-with-libgit2-alone.md)). Asked to join a workspace on a computer by an invite link, over the public
DHT, it found the computer and was let in, and then waited for ever with the workspace's first copy in hand. Run so
again on a Mac, under Bare, it did the same. Three things stood in the way, each fixed here.

## A channel's stream, as Bare's streams take it

A link's channels (git, packs, tunnels: link.ts) each carry a `Duplex` that was made from options (`read`, `write`,
`final`, `destroy`), as Node takes them. Bare's streams (bare-stream, on streamx) take Node's way of reading, writing
and destroying only from a subclass's methods (`_read`, `_write`, `_destroy`); options go to streamx, which calls them
otherwise (`read(cb)`, `write(data, cb)`, `destroy(cb)`). So under Bare a read never ended, a write's callback was taken
for its encoding, and a destroy had none. Now the stream is a subclass, `ChannelStream`, its parts as its methods: as
before on Node.

## A pack's end, said by `end`

A pack is read to its last byte, then its stream to its end, to be sure nothing more comes (packs.ts, `Reader`). Under
Bare a duplex's async iterator goes on until its writable side is done too, and the asking end never ends that: the
pack, all of it in, was waited past for ever. The reader now takes the stream's `end` as its end, which both runtimes
say once all of it has been read.

## A device with no git program says so, and is fetched from by packs

A computer with the git program fetches from other devices by git's protocol, unless asked to fetch by packs
(`KURAA_PEER_PACKS=1`, 0227, still the owner's choice to make the default: 0248). A host with libgit2 alone, as on a
phone, serves no git protocol: the computer was refused (*Serving a fetch is not something this device's git does*),
and never took the phone's work. Now such a device says, in its hello to a device it is paired with, that it serves no
git (`servesGit: false`), and any device fetches from it by packs, whatever it fetches by otherwise (transfer.ts,
`packLink`). A device that says nothing serves git, as all did before. A hello may come before the device sending it
counts this one paired, and say nothing of it then (joining, a link made anew): a fetch by git's protocol is refused,
and waits for its retry, which grows to a minute. So a hello that says it now (`servesGit` changed) is fetched from at
once, as a change of its branches is (node.ts).

And refused at once: a request for git's protocol, made of a device with no program to serve it, was refused only in
its log, its stream left open; the asking git then waited out its ten minutes, and every later fetch from that device
waited behind it. Now such a request's stream is closed as it comes, and any serving that fails closes its stream, so
the asking end is never left waiting for what will not come (transfer.ts, `serveGit`).

## And libgit2 loaded as Bare loads an app's addons

On iOS the libgit2 module is a framework in the app, which Bare loads as a linked addon: `@kuraa/git-native` loads one
so where it is named so (`KURAA_GIT_NATIVE=linked:es-git.framework/es-git`), a file elsewhere.

## What it then did

In the iOS Simulator, joining a computer's workspace (a host under Node, with the git program) by an invite link over
the public DHT: let in and serving 6.7 s after the app's launch; a file made on the computer there 1.2 s later, and one
made on the phone on the computer 0.6 s later; both with the same files. Under Bare on a Mac, the same.

A test runs a computer with the git program beside a host with libgit2 alone, each taking the other's work, the phone
serving no git (peers.test.ts).

## Not yet

- **Bare in the tests.** These were found by running the host under Bare by hand; the host's tests run under Node
  alone, so nothing would find the next such difference (0221, step 7). Two other streams made from options, both
  downloads (office, voices), are not on a phone's path yet. *Done in [0265](0265-the-host-under-bare-in-the-tests.md).*
- **Joining when the inviting device is a server**, and seats, under Bare: not tried.

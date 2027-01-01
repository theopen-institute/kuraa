---
status: in progress
area: process
changes: [0238, 0921]
---
# 1119 · People simulated: a few of them, using Kuraa through its page for days

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1125](1125-what-the-people-sim-found-mended.md).
<!-- /made -->

> Changes [0238](0238-tests-for-real-questions.md): a run that is no test, left going to find what no one thought to ask.
> And [0921](0921-a-network-sim.md): its networks last, a computer moves between them, and people live on them.

**Status: asked for by the owner (2026-12-30); steps 1 to 3 built.**

## Why

> The owner (2026-12-30): *"I'd like to simulate real behavior over a period of time by multiple users in multiple
> workspaces to identify bugs and flaws in realtime (not as tests)"*, and then: *"more complicated interactions over a
> longer period of time, dynamically testing the actual UI"*, with *"new user creation, server features, identity
> management, etc. anything we can"*.

A test asks a question someone had. What comes in from the field is what no one asked: a phone asleep while a
document is renamed, a server joining a workspace made a moment ago. It comes from people doing ordinary things for a
long time on poor networks, and it leaves only what a report says.

## What is decided

- **People at devices of their own**, each a real host with a real browser (Chromium, WebKit, a phone's page) on it, on
  the network sim's networks, with a server. All they do, they do on the page: no act asks the host's API.
- **Scripts are the hands, Claude the author and the reader.** Acts are chosen by each person's habits, from a seed, so a
  run goes on all night at no cost. Claude (or anyone) can look at a page, tell someone what to do next, take a person
  over, and reads what was found. A seed makes the same choices again, not the same timing.
- **A day is some minutes.** In it they write and move, while devices sleep, travel, lose the network and crash. In the
  evening all is quiet, and what must be true is reckoned; then an *episode* is played: someone new, a second device, a
  role changed, a device or person removed, every device lost, a server down.
- **Each sentence typed has a mark of its own**, in a ledger from the keys to every device's files. So work lost,
  doubled, garbled or never written is told from work someone took out.
- **More people than are on at once.** A dozen people on fourteen devices, about five on together, by turns, as most have
  Kuraa closed most of the time: each comes back to their own files, identity and browser, hours or days behind. So a
  run's size is the devices on at once (`--at-once`; each takes 0.8 to 1 GB), not its people. Asked by the owner
  (2026-12-31): *"Couldn't we have more users if only a few ran at once?"*
- **Several workspaces and servers, each a case of its own** (`cast.ts`): one shared by nine, with a folder three of them
  read, encrypted; one with someone who may only read; one of two people, end-to-end encrypted, on both servers; one on no
  server, whose work moves only while two of its people are on together.
- **People come and go as the others work** (`comings.ts`): by a link, by words said aloud, into an encrypted workspace
  while all its people are off; they leave, or are taken out as they type or while their computer is off, and come back;
  a folder's readers change; a server crashes, is cut off, slow, taken out and brought back.
- **Each evening those on are reckoned; every few days, everyone** (`--meet`): called in by turns, twice round, until
  every device can have what every other wrote. Then no copy may differ from another, and each device and server is
  looked through, its history too, for any sentence written where its person was no reader.
- **Two versions in one world** (`--older v0.39.8`): all begin on a release, as it was published (its server's package, host
  and page), and each device and server updates on a day of its own, in the first two thirds of the run. So what people
  have while some are on the old one and some on the new is lived through before a release, its merges above all
  ([0038](0038-equal-peers.md)): a run before each release that changes how devices merge or sync begins so.
- **What is watched**: that all devices agree once all is quiet; that each sentence is in every copy, once; that a page
  shows what its disk has; the page's errors, alerts that stay, a page that freezes or says it is not connected when it
  is; a host that dies; how long joins take; that whoever is out reads nothing written after. An act that cannot be done
  is a finding too: the app's fault or the script's, which its picture shows.
- **It is no gate.** No release or merge waits for it, and CI does not run it. A finding is looked into, and one that is
  the app's becomes a fix with a test, or a scenario of the network sim's.
- **The watch is watched**: `plant` makes a fault on purpose, which must be found.

## How

`node dev/people/people.mjs up --hours 8`; the rest is at its top, and in the wiki
([Developing Kuraa](../wiki/Development.md)). It has a Podman machine of its own (`people`, 7 GB: each device on, with
its browser, takes about 0.9 GB).

## Steps

1. The world: three people, two workspaces, a server, their everyday acts, mishaps, the watch and its report. *Built.*
2. Outside hands: look, take over, tell, befall, plant. *Built.*
3. Episodes of people, devices and servers. *Built.*
4. More of what people do: moving between folders, pictures, permissions, private files, backups, export.

## The first night (2026-12-31)

> Three people for 33 days of theirs, about 5,800 acts and 2,900 sentences; their devices agreed each evening but one.

What it found that is Kuraa's:

- Comments deleted for everyone as the app quits, after their document's session moved to another device (two times, five comments). *Done in [1125](1125-what-the-people-sim-found-mended.md).*
- A document there twice, where a rename arrives over words not yet written (eight documents). *Done in [1125](1125-what-the-people-sim-found-mended.md).*
- A server's join that stood still for 86 seconds, one of two. *Done in [1126](1126-a-dht-node-kept-once-and-places-announced-at-once.md).*
- Others' comments left behind by a deleted document. *Done in [1120](1120-others-comments-go-with-their-document.md).*
- Smaller: a comment made just before a crash not committed until the next start; an error in the search's own cleaning;
  `GET /api/peers` failing three times; an identity recovered over a hotspot finding no device, two times of three. *Done in [1125](1125-what-the-people-sim-found-mended.md)
  and [1126](1126-a-dht-node-kept-once-and-places-announced-at-once.md).*

And a quarter of an hour the morning after, its own mistakes mended, found these, all Kuraa's:

- Words lost for good (two times): typed in a document whose session another device leads, that device just gone, and the
  document then renamed, or deleted and put back, before the leader had them. *Done in [1125](1125-what-the-people-sim-found-mended.md).*
- On a touch screen, comments near each other on the page: a tap on one is its neighbour's (two times; 26 taps of the
  night's 128). *Done in [1125](1125-what-the-people-sim-found-mended.md).*
- A comment made a moment before its document is deleted, left behind. *Done in [1120](1120-others-comments-go-with-their-document.md).*

What it said that was its own mistake, mended since: a deleted document's comments counted as lost; a device used before
its page was open again after a quit or a crash; a notice shown twice taken for one that stayed; a search for a comment's
words; one document's copies said pair by pair. Two devices meeting by words at the café, which lets no UDP through, find
no one: as designed, so no one tries it there.

## Later

- Someone with a browser alone, brought into a workspace by the server's owner (Your servers › People), and writing there.
- The desktop app itself, and the phone's host under Bare, for one of the people.
- Days that are months: the devices' clocks set ahead (dev/tests/trials/clock.mjs).
- A Linux computer of its own, for more people and longer runs.

---
status: in progress
area: research
changes: [0191, 0417]
---
# 0873 · A site linked whole: Sites, and Ghost

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0967](0967-a-link-kept-by-the-computer-it-was-made-on.md), [1085](1085-once-each-and-said-plainly.md), [1086](1086-connections-a-line-each.md), [1108](1108-ten-open-questions-answered.md) and [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md).
<!-- /made -->

> Widens [0191](0191-outside-data-viewed-copied-or-linked.md)'s link to a new kind of source, a site, as
> [0465](0465-a-tablets-folder-linked-whole.md) widened it to a tablet's folder; keeps *kept in step by its linker
> alone*. Adds to [0417](0417-feature-5-shell-and-surfaces.md) §9: a feature may reach the host of an address its person
> entered with one of its credentials. `kuraa.host.credentials` goes to 1.2; `sites.kinds` and `sites.connections` 1.0
> are new.

**Status: step 1 built.** The owner asked (2026-12-17): *"I'd like a sync interface for the ghost blogging platform,
where a workspace can act as a comprehensive backup for the entire website. Is that possible?"* Told what Ghost's Admin
API gives an integration's key and what it does not (members' payment history, email analytics; the whole-site export
an experimental endpoint refusing integrations), they asked what kind of thing a site is: *"At present, the remarkable
sync is based on treating it as a device, canonically stored remotely … It's not a device exactly. Also, is 'folder'
the right unit for a full sync?"*; then whether devices should be linkable at a workspace's top too, *"looking for
parity between devices and sites where appropriate but divergence where needed"*; then, the answers below given,
*"Okay, move forward with this prototype."*

## Why

A blog's posts are a writer's writing, kept by the blogging platform. A workspace holding them would give the writer
their history, search, Kuraa's editing and export, and a backup that is theirs, without copying posts in by hand.

## What is decided

### A site is a thing of its own, not a device

A device (0181) is what one person reads and writes on away from Kuraa, paired with their account, holding their notes.
A site is shared, written by several, holds its writing with a publication state, and has readers. So it is its own
thing: **Sites**, a broker of kinds of site (`sites.kinds`), as Devices is of kinds of device (0427 §4), its first
provider **Ghost** (`site-ghost`), with its own credential, which Sites never holds. Both are the person's features.

### Linked whole, to a folder or to the whole workspace

A site is linked whole: a site has no folders of its own, so nothing smaller is worth linking. It is linked to a place,
which is **a folder** of a workspace or **the whole workspace** (its top), declared where it is linked as a tablet's
folder link is (`.kuraa-link`: the kind, the site's address, its name, who linked it, the documents left out), so
that a workspace may be a site's backup and nothing else, or hold a site beside other writing.

### What a link claims: its kind's folders, not the place

A tablet's folder link claims its whole folder: the tablet decides everything in it. A site's link claims only the
folders its kind lays out in the place: each collection's (Ghost: *Posts*, *Pages*) and the site's own (*Site*). The
place's other folders and files are left alone, so a workspace linked whole to a site still holds other writing, and a
tablet's folder beside it. Linking is refused where a folder it would claim holds files already, is claimed by another
link, or the place is inside another link's claim; and where the site is linked elsewhere in the workspace already.

### The layout is the kind's, written once

Where a tablet's documents go follows the tablet's folders. A site's documents have none, so where each goes is its
kind's to say, the same on every computer: Ghost's posts by the year they were published (*Posts/2024/*), its drafts in
*Posts/Drafts/*, its pages in *Pages/*, each named by its slug. A document's place changes when the site's facts change
(a draft published moves to its year). What a site organises by and a folder cannot hold (a post's several tags) goes
in the header.

### What each document holds

Its header carries what Kuraa's documents already carry: its title; Document details' `status` (Draft, Published,
Scheduled, Sent), `keywords` (its tags) and `synopsis` (its excerpt); Pandoc's `author` and `date`; `image` and `url`;
and the link's own fields (`kuraa-ghost-document`, `kuraa-ghost-site`, who linked it). Its body is the site's HTML made
Pandoc's Markdown by the host's converter (pandoc.wasm), kept as raw HTML where that fails. Beside it, in its own files,
the images it shows, and the site's record of it whole (`ghost.json`: its HTML, its Lexical,
every field), so that nothing of it is lost to the Markdown and the site could be made again from it. The site's own
files (its details, settings, tags, staff, newsletters, tiers, offers) are JSON in *Site/*.

### Images stay with the documents

A document's images are kept beside it, and its text shows them from there, wherever the site keeps them: on its own
host, and where its kind itself puts them (for Ghost, photos chosen in its Unsplash picker, `images.unsplash.com`, and
its stock images, `static.ghost.org`, which the component declares as hosts it reaches). The owner, trying step 1 on
their site, whose images missing were all Unsplash photos: *"They should stay with the files."* An image is named by
its address, ending as the image does where the address does not say (Unsplash's). Documents made before this are made
again once (each kept with the way it was made, `MADE`). An image a writer embedded from any other site stays shown
from there, and its place says so: reaching any host would need a way for a feature to fetch an image from anywhere,
which 0417 §9 does not give.

### Kept in step one way, by the linker's Kuraa

The site is canonical (0191). Every fifteen minutes, sooner while a place is still filling and a moment after it is
linked, the linker's Kuraa lists the site (a few requests whatever changed), reads and writes only the documents whose
version there is not the one it last wrote (kept on its computer, not in the workspace), ten a batch for at most five
minutes a round, and moves, makes and takes away documents as the site has them: one gone from the site is taken away
here (undoable) when it is gone two rounds running. What is changed here in a linked folder is put back: a document
deleted is made again, one moved is moved back, one edited is written over when the site's changes. A document unlinked
from its banner is left out of the link from then.

### What is not read

Members are not read: a list of subscribers' addresses in a workspace would reach every device and person in it.
Staff are read without their addresses. Ghost's email history, analytics and members' payments are not reachable.

### A credential with an address (`kuraa.host.credentials` 1.2)

A feature reaches only the hosts it declares (0417 §9), but a blog lives wherever its owner put it. So a credential's
`user` may say `address: true`: the name entered beside the key is the address of what it reaches. The host reads it
(`https://` where no scheme is given, `http://` only on this computer, its path kept, nothing else in it), lets what
checks the credential reach its host, keeps it with the account (`account.address`, as the host read it, whatever the
component's check says), and lets the feature's parts reach its host while the credential is kept. It travels with the
credential to the person's other computers. The credential row asks the address first, and says it beside the account.

## Parity and divergence with Devices

| | Devices (a tablet) | Sites (Ghost) |
| --- | --- | --- |
| The source | one person's, paired | shared, many authors |
| What is linked | a folder of the tablet, or all of it | the whole site |
| Where | a folder of the workspace | a folder, or the whole workspace |
| What the link claims | its whole folder | its kind's folders in the place |
| Its structure | the tablet's folders, followed | laid out by the kind |
| Declared in | `.kuraa-link` | `.kuraa-link` |
| Kept in step by | its linker's Kuraa | its linker's Kuraa |
| Changes made here | sent, behind a switch (0465 step 2) | put back (step 1) |
| Deleted here | to the tablet's trash, behind the switch | put back, never deleted there |

A tablet's link at the workspace's top was asked about and not built: a tablet brings documents only, so its top adds
nothing a folder named for it does not. The place a link is made at is the same thing for both; what it claims is each
kind's.

## Steps

1. **One way, from the site** (built): Sites and its contract, Ghost and its client, the credential's address, the
   settings panel (your sites; this workspace's places, Keep in step now, Unlink; Link to the whole workspace or a
   folder), the banners above linked documents.
2. **Changes made here sent to the site**, behind a switch of the person's as a tablet's are (0252): a document's text
   and header written back, Ghost's own check against a changed post (`updated_at`); its Markdown made HTML for Ghost,
   its record's cards kept where the Markdown did not change them. **Publishing is a command of its own**, never a
   header's `status` changed; a published post deleted here is put back, never deleted there.
3. **The rest of the site**: its theme, redirects and routes, read through what Ghost Admin uses and Ghost does not
   document; members, only into a workspace that is sealed (0073), and asked first.

## Not decided

- Whether a document of a linked place should be read only in the editor, as its banner says, rather than written over
  at the next change there. *Settled by [1152](1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md): read only.*
- Whether drafts belong in a backup by default, or only on the person's word.
  *Settled by the owner (2026-12-30): only when asked for, in [1108](1108-ten-open-questions-answered.md).*
- Members: whether at all, and where (step 3).
- Images at the site's public address where Ghost Admin is on another host and redirects there: refused as a redirect
  elsewhere, so shown from the site. *Known limit.*
- Images a writer embedded from any other site: whether a feature may fetch an image (and only an image) from any host,
  without the page's word, for a backup to be whole.
- Several sites of one kind for one person: the credential is one per kind now.

## Later

- Devices' links do not yet know what Sites' claim: a tablet's folder may be linked inside *Posts/*. The link
  machinery of the two shared, each kind saying what it claims.
- One Kuraa on a computer keeping a site's link at a time, as 0581 does for a tablet's.
- Sites in a server device (a browser signed in to a server).
- A Sites view beside Devices, and linking from a folder's menu.
  *Partly built in [1086](1086-connections-a-line-each.md); left: a Sites view, and linking from a folder's menu.*
- A site made again from a workspace that holds it.

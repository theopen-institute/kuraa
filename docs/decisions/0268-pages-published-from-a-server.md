---
status: in progress
area: render
---
# 0268 · Pages published from a server, for anyone with the link

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0966](0966-names-from-other-devices-taken-one-way.md), [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md) and [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).
<!-- /made -->

**Status: step 1 built** (*Built: step 1*, at the end); the rest proposed. Adds to the policy ([0066](0066-permissions-without-a-centre.md),
[0110](0110-the-owner-reads-everything.md)), to what a server does ([0099](0099-servers.md)) and to its web
side ([0170](0170-signing-in-to-a-server-from-a-browser.md)), and lets people who are not in a workspace read,
and comment on, what its members choose to show them ([0082](0082-annotations.md),
[0133](0133-inline-comments.md)).

The owner's direction:

> "Servers should be able to "Publish" pages, giving them access to non-registered people with a link,
> either with or without a password. (Similar to Notion's publish function). […] Read only, but
> comments/annotations optionally available."

Asked five things, the owner chose:

- **Who may publish**: anyone who may change who reads the page.
- **A file in a space** may be published to anyone with the link, no password needed.
- **A snapshot**, "with UI for updating from the original document", not a page that follows every change.
- **Comments shown on the page**, with no review before they are: "No review mode now, but allow for that."
- **A publication stays until someone unpublishes it**, its publisher taken out of the workspace or not.

## What it is

Someone opens a document (or a folder) and chooses **Publish…** from the document's menu. Kuraa makes a
link, `https://<server>/p/<id>`. Anyone who opens it reads the page, rendered as the document was when it
was published, with no account and no app. With a password set, they type it first. Where comments are on,
they can select a passage and comment, giving a name, and read the comments already there. **Update the
published page** later puts the document as it is now in its place, at the same link; **Unpublish** takes it
away.

Only a server with a web address (`--web-domain`, 0170) serves pages: a person's computer is not reachable
from outside, and a headless server serves no page. A workspace with no such server says so in the dialog
(*Pages are published by a server with a web address. Add a server…*).

## Four things it keeps

1. **Publishing decides who reads, so it is in the policy.** It widens a page's readers to anyone with the
   link, so it is the right to change who reads that page: for the workspace's own files, an admin's; for a
   space, its maker's or the owner's (0110). As every right in the policy, it is signed, judged by every
   device alike, and on record.
2. **A server authors nothing** (0099). Visitors' comments are not commits a server makes, nor anything that
   counts as a member's word.
3. **Nobody is served by filtering.** 0170 gave each signed-in person a copy of their own rather than teach
   some thirty routes who is asking. A visitor reaches none of those routes: the server makes the page for
   publication and serves it from a few routes of its own, which pass nothing to a workspace's host or a seat.
4. **A server runs no code.** It renders Markdown as every host does (pandoc's WebAssembly build, 0107,
   already loaded on servers); R Markdown waits (*Not yet*).

## In the policy: a publication

Two new operations, signed by a person as every other is:

- **`publish`**: `{id, path, space, version, kind}`, and, from their steps, `password`, `comments` and `shown`
  (each a field added to what is signed, as `join`'s were: an operation without one is as before).
  - `id` is random (128 bits) and is the link's. Publishing again with the same `id` is an update: the same
    link, a new version or new settings.
  - `path` is in the clear for the workspace's own files, and hashed for a file in a space, as the policy already
    keeps private paths (`h:<sha>`), with `space` naming the space; only so (a shape the policy checks).
  - `version` is the commit the page is rendered from: of the workspace's branch, or of the space's history
    for a file in a space. That is the snapshot (below).
  - `password`: whether there is one, and the password's check value sealed to each of the workspace's servers
    (below); never the value itself, readable by members.
  - `comments`: `off` or `open`. `reviewed` is kept for later: a device or server that does not know a mode
    treats it as `off`, so adding one later breaks nothing.
  - `shown`: whether the workspace's own comments are shown on the page (below).
- **`unpublish`**: `{id}`.

**Who may make them**: whoever may change who reads the page's file when they sign it (`Policy.mayPublish`):
an admin for the workspace's own files (admins say who reads a folder), the space's maker or the owner for a
file in a space (`mayChangeSpace`). Every device judges that by the `space` the operation names, as it cannot
know a private path; the server, which knows it, serves a page only while its file is in that space still. An
update names the same file in the same space. An ID unpublished is gone for good: a `publish` of it made at the
same time as the `unpublish`, or after, counts for nothing. (A setting of the owner's to turn publishing off,
or keep it to admins, would be an operation of its own: *Not yet*.)

**A publication outlives its publisher's place.** It is judged when it is made, as every operation is, so its
publisher taken out later leaves it published, as the owner asked, until someone who may unpublish it does.
The dialog names who published it and when.

**Every member can see a publication's link**, as every member receives the policy. So a member who does not
read a space can open a page published from it without a password. The owner chose to allow it: a link for
anyone is for anyone, members too. The dialog says so where it publishes a file from a space (*Anyone with the
link can read this page, people in the workspace who cannot read this file too. A password keeps it to those
you tell*).

A new kind of operation is a compatibility break: an older device refuses it, and every operation after it
waits for it on that device for ever. So they count only under **rules 16** (0121's versions: the owner's
device says it once it runs this release), and `PROTOCOL` is 16; two devices sync only where the workspace's
rules are no later than the older one's protocol, so a device on protocol 15 is told to update rather than
sent what it cannot read. (No rules 15: protocol 15 would meet it.) The release is a minor one.

## The link and the password

- **One link per server**: each server of the workspace with a web address serves every publication, at its
  own domain. A server says where its web side is with how it stands (`health`, 0121: `web`, an origin alone),
  and each member's device keeps the last it heard (`kuraa-server.<device>.web` in the repository's settings),
  so the dialog has the links when no server is connected. It lists one link per server.
- **The password stays off the policy's readable part.** The publishing device makes a check value (scrypt,
  salted) and seals it to each server's key, which the policy already lists. A server added later gets it
  from a server that has it, over the peer protocol, sealed to its key: servers are trusted with everything
  (0110).
- **Visitors who type it** get a cookie for that page alone (`Path=/p/<id>`, HttpOnly, Secure, SameSite=Lax),
  bound to the check value, so a new password signs every visitor out. Tries are limited as signing in is.
- **Changing or removing the password** is an update (a `publish` with the same `id`).

## What visitors see: a snapshot, and updating it

**The page is the document at its `version`**, rendered by the server from its own copy, which holds that
commit: never a member's edits not yet committed, and only what the workspace's write gate took.

- **Reading nothing its readers do not.** What the document draws in (images, the workspace's bibliography)
  comes from the commit it shows, which is of its own history: the workspace's, or its space's. A document in a
  space reads the workspace's own files too, as the server has them now (everyone who reads the space reads
  those). Never another space. A link to another document becomes a link to its page where it is published in
  the same publication (a folder) or another one, and plain text otherwise (*Not yet*: shown as pandoc makes it).
- **Rendered once per version**, kept in the workspace's folder on the server
  (`.git/kuraa/publications/<id>/<version>.html`), and served from there.
- **A folder** is a small site: its documents in the folder's order, each a page, with the list beside them.
  It has one version, so updating it updates every page.

**Updating, in the app.** Where a document is published, its menu says so (*Published · 4 changes since*),
and the Publish dialog offers **Update the published page** (a `publish` with the same `id` and the commit now)
and **What changed since**, which opens the history's comparison of the two versions. Whoever may publish the
page may update it. The file list marks a published file or folder.

## The page, and keeping it safe

- **Routes of its own** on the server's web side (`web.ts`): `GET /p/<id>` and `/p/<id>/<document>`, `POST
  /p/<id>/password`, `GET` and `POST /p/<id>/comments`. Nothing else is open without a session, as before.
- **The document cannot run anything.** Pandoc passes raw HTML through, and the page is on the server's own
  domain, where members' sign-in cookie (`__Host-kuraa`) lives: a script in a published document could act as
  any member who opens it while signed in. So the rendered document is sent with a policy that sandboxes it
  (`PUBLISHED_CSP`, as the render's own is, 0041): an origin of its own, no script, no request, links opening
  in a new tab. Step 1 serves it so, alone. With comments (step 4), it is shown in a frame under that policy,
  and around it a reader page of Kuraa's (a small page of the web client's build), under a policy that runs
  only its own script, draws the comments and takes new ones.
- **A domain of its own, optionally** (`--publish-domain`): pages there are sent no member's cookie at all.
- **Not for search engines**: every page says `noindex`, and `robots.txt` says the same of `/p/`.
- **Unpublished** is a 404, the same as a link that never was.

## Comments on the page

**Visitors' comments.** Where `comments` is `open`, a visitor selects a passage (or the whole page) and
comments, with a name of their choosing, shown as a visitor's (*Eve · visitor*). They may reply to any
comment on the page. Their comment is shown at once, to every visitor, as the owner asked; a review before
it is shown is `reviewed`, for later. A visitor's browser keeps a token that lets it remove its own comments.

- **Kept by the server, outside git**, in `server-data/publications/<id>/comments.jsonl`: W3C annotations, as
  members' are, anchored to the published version by the same selectors (quote and position), their `creator`
  a name that proves nothing, their `id` `urn:kuraa:visitor:<publication id>:<uuid>`.
- **Brought to the members** as outputs are (0058): on a ref of the server's own,
  `refs/kuraa/visitors/<server key>`, a commit with no parent signed by the server's key, one for the
  workspace's own files and one for each space, sent only to devices that read it, as spaces' history is
  (`spaceHeads`). It is data beside the history, never merged and never anyone's word: 0099's "a server signs
  nothing else that counts" stays true, with this said beside it.
- **In the app**, members see them in the margin and the Comments panel, under *From the published page*, on
  the document as it is now: each found again by its quote, as members' comments are after edits, or listed as
  no longer found. A server taken out of the workspace takes its visitors' comments with it, as a removed
  device's outputs go.

**Members' comments on the page.**

- **Replies to visitors** are members' comments as any other: a `replying` annotation in the member's own file
  (`@<identity>.jsonld`), its target the visitor's comment. Shown on the page wherever visitors may comment, so
  that a conversation is seen by both sides, under the name the workspace knows the member by.
- **The workspace's own comments** on the document are shown on the page where the publication says `shown`:
  those in its files at the published version, updated with it. A choice in the dialog, off at first (*Show the
  workspace's comments on the page. Everyone who reads the page sees them, and who wrote them*), since what
  members say to each other was written for each other. Inline comments (0133) are shown inline, as in the app.
- **Taking a visitor's comment down** is a `moderating` annotation (W3C's own motivation) in the member's own
  file, its target the visitor's comment. It counts where its maker may publish the page; the server stops
  showing the comment once it has the commit, and devices hide it.

**Against abuse**: a comment's length capped (4,000 characters), so many a minute from one address, so many
on one page, links shown as text, and none of it rendered as HTML. A password keeps a page's comments to the
people told it.

**Unpublished**, a page's visitors' comments stay with the members (the server's ref), marked as from a page
no longer published, until whoever may publish it clears them.

## Order of work

1. The policy's `publish` and `unpublish`, the Publish dialog, and a single Markdown document served with no
   password and no comments: render, routes, the sandboxed frame, updating, unpublishing.
2. Passwords.
3. Folders as a site.
4. Visitors' comments (`open`), members' replies, taking one down, the server's ref to the members.
5. The workspace's comments shown (`shown`).
6. A domain of its own for pages.

Each step is a merge of its own.

## Built: step 1

- **The policy** (`policy.ts`): `publish` and `unpublish`, their shapes (a private path by its hash, with its
  space, and only so), who may make them (`allowed`, `Policy.mayPublish`), what they do (`effect`:
  `Policy.publications`; an ID unpublished, gone for good). Both change the workspace (`CHANGES_WORKSPACE`): a
  key a server holds signs neither (0174), a seat asking its person's present key instead. `KNOWN_RULES` and
  `PUBLISHING_RULES` 16, `PROTOCOL` 16 (`MIN_PROTOCOL` 13, as before). Described for a present key to confirm
  (`describeChange`).
- **Where pages are**: a server's web side said in its `health` (`PeerOptions.webOrigin`, from
  `--web-domain`), checked as an origin alone (`webOriginOf`), kept (`PeerNode.serverWebOrigins`).
- **The host**: `GET`, `POST` and `DELETE /api/publications` (`Peers.publications`, `publish`, `unpublish`):
  the file's pages, their links, how far behind each is (versions of the file since, and whether its text is
  other); publishing commits what is being typed first (`Host.committedAt`), and refuses, saying why, where it
  may not (a person who may not; rules before 16; a document that is not Markdown; no server with a web side).
- **The server**: `Hub.publishedPage` finds the publication in a workspace it holds and makes its page
  (`publications.ts`: from the commit, by the renderer that needs no environment, kept per version), refusing
  one whose file has moved to another space; `GET /p/<id>` serves it, sandboxed, not cached as anything but
  that version, kept from search engines (`x-robots-tag`, `robots.txt`); a version not here yet is a 503 that
  says so, an unknown or unpublished ID a 404.
- **The app**: **Publish…** in the document's ⋯ menu, where the workspace is shared; the Publish dialog
  (`PublishDialog.vue`): Publish; each page's link on each server, **Copy link**, **Open**; when it was
  published and by whom, and how far the document has moved on since; **Update the published page**;
  **Unpublish**, asked again. Not yet: *What changed since*, the menu and file list saying a document is
  published.
- **Tested**: `policy-publish.test.ts` (who may publish, update and unpublish; an ID unpublished, and one
  unpublished at the same time as an update; a file in a space by its hash; a publication outliving its
  publisher's place; nothing under rules 14, all of it once 16 is said); `publish.test.ts` (an owner's
  document served by the server from its copy, sandboxed and kept from search engines; the page staying as
  published while the document moves on, then updated at the same link, then gone; a file in a space,
  published by its hash and served).

## Not yet

- **A setting of the owner's** turning publishing off for the workspace, or keeping it to admins: an operation
  of its own, under later rules. *Left open in [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md): with the next change of what devices must agree on.*
- **R Markdown.** A server runs no code. Later: rendered with the chunks' outputs the members' devices already
  share (0058), running nothing. *Decided against in [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).*
- **Review before a comment is shown** (`reviewed`): a member's `moderating` annotation approving it. *Decided against in [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).*
- **Search engines**, a publication's own address (`/p/my-essay`), a book compiled from a folder (0093)
  published as one. *Done in [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md): a folder published as one; decided against: search engines, and an address of its own.* (A link that ends on a date: [1137](1137-ten-more-open-questions-windows-items-and-scrivener-folders.md)'s Later.)
- **Copying a visitor's comment into the workspace** for good, as a member's, so it outlives the server. (Waits for visitors' comments, step 4.) *Decided against in [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).*

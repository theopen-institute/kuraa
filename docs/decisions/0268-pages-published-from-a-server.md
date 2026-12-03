# 0268 · Pages published from a server, for anyone with the link

**Status: proposed.** Nothing built. Adds to the policy ([0066](0066-permissions-without-a-centre.md),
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

- **`publish`**: `{id, path, kind: document | folder, version, password, comments, shown}`.
  - `id` is random (128 bits) and is the link's. Publishing again with the same `id` is an update: the same
    link, a new version or new settings.
  - `path` is hashed where the path is private, as the policy already keeps private paths (`h:<sha>`).
  - `version` is the commit the page is rendered from: of the workspace's branch, or of the space's history
    for a file in a space. That is the snapshot (below).
  - `password`: whether there is one, and the password's check value sealed to each of the workspace's servers
    (below); never the value itself, readable by members.
  - `comments`: `off` or `open`. `reviewed` is kept for later: a device or server that does not know a mode
    treats it as `off`, so adding one later breaks nothing.
  - `shown`: whether the workspace's own comments are shown on the page (below).
- **`unpublish`**: `{id}`.

**Who may make them**: whoever may change who reads the page's path when they sign it (`Policy.can`, a new
`publish` capability, reached the way `mayChangeSpace` is). The owner's `rules` (0121) gain one: publishing
off, admins only, or (the default) whoever may change readers.

**A publication outlives its publisher's place.** It is judged when it is made, as every operation is, so its
publisher taken out later leaves it published, as the owner asked, until someone who may unpublish it does.
The dialog names who published it and when.

**Every member can see a publication's link**, as every member receives the policy. So a member who does not
read a space can open a page published from it without a password. The owner chose to allow it: a link for
anyone is for anyone, members too. The dialog says so where it publishes a file from a space (*Anyone with the
link can read this page, people in the workspace who cannot read this file too. A password keeps it to those
you tell*).

A new kind of operation is a compatibility break: `PROTOCOL` rises, and the release is a minor one.

## The link and the password

- **One link per server**: each server of the workspace with a web address serves every publication, at its
  own domain. The dialog shows the first, and lists the others.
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

- **Rendered as its publisher read it.** What the document draws in (images, included files, the
  bibliography, a drawing) comes only from files whoever made the `publish` could read when they made it.
  A link to another document becomes a link to its page where it is published in the same publication (a
  folder) or another one, and plain text otherwise.
- **Rendered once per version**, kept in the server's data (`server-data/publications/<id>/`), and served
  from there.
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
  any member who opens it while signed in. So the rendered document is shown in a sandboxed frame with the
  render's own policy (`RENDER_CSP`, as Preview does, 0041): an origin of its own, no script. Around it, a
  reader page of Kuraa's (a small page of the web client's build), under a policy that runs only its own
  script, draws the comments and takes new ones.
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

## Not yet

- **R Markdown.** A server runs no code. Later: rendered with the chunks' outputs the members' devices already
  share (0058), running nothing.
- **Review before a comment is shown** (`reviewed`): a member's `moderating` annotation approving it.
- **Search engines**, a publication's own address (`/p/my-essay`), a link that ends on a date, a book compiled
  from a folder (0093) published as one.
- **Copying a visitor's comment into the workspace** for good, as a member's, so it outlives the server.

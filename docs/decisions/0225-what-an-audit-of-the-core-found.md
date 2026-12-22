---
status: done
area: process
changes: [0072]
---
# 0225 · What an audit of the core found, and what changed first

> Changes who is let go of when taken out ([0072](0072-ranks-devices-and-changes-not-kept.md)), what a link
> serves ([0071](0071-network-review.md)), how many records of who people are a workspace keeps (as
> [0136](0136-what-a-review-of-the-whole-application-found.md) for operations), how a change kept out meets a
> rename ([0222](0222-kuraa-makes-its-own-merges.md), merge version 8, not yet released), how a note's change
> reaches a linked document ([0177](0177-reference-libraries.md), [0191](0191-outside-data-viewed-copied-or-linked.md)),
> what a session on a shared computer may do ([0173](0173-each-person-their-own-storage-in-a-browser.md),
> [0174](0174-keys-a-server-holds-change-no-one.md)), what Preferences keeps of a flag
> ([0047](0047-browser-equals-desktop.md)), what a save keeps of a file ([0037](0037-host-safety.md)), and what is
> committed for a space's readers ([0069](0069-permissions-on-files-and-folders.md)). No `PROTOCOL` bump.

**Status: built, what it left done by later records (*Not done*).** The owner asked for a complete audit of the core (the host and its peers, the client,
the session, the kernel, the server, the shells and the contracts; components aside), for bugs and refactors, and
for what in the core should be a component; then to handle the major things first. Seven reviews, one to an area,
each read its files whole; every finding came with what would go wrong and how, and the worst were checked again
against the code. Some ninety were found besides what 0136 and 0189 record. The twelve worst, and one more found
while fixing them, are fixed here, each with a test that fails without it. The rest, the refactors and the
components, are in the audit's report, kept outside the repository, and summarised under *Not done*.

## The peers

- **A person taken out on this device is let go of here.** Removing a person (or changing their role, or a redo)
  told their devices and left their links open: one paying no heed went on fetching every commit and reading every
  room's edits until its connection dropped. Now, as `removeDevice` and a removal taken from another device already
  did, the link of every device that is out is closed a second after it is told; until then it is served no git, no
  tunnel, no refs and no room's edits, and nothing it sends is taken but its asking for the records it lacks.
- **A git or tunnel channel carries one request.** Each request on a channel started another `git upload-pack`, so
  one device (one let in by a link anyone may use, too) could start thousands. A second request closes the channel,
  and at most four upload-packs run for one device at once.
- **Records of who people are cost what they are.** Identities were worked out by scanning every inception for each
  identity, and every key-event was hashed again for each one kept, before the policy's limits were counted: twenty
  thousand made-up identities from one device froze every device for some twelve minutes, and again at each start.
  Now each inception is hashed once and each rotation found by the event it follows, what is held is looked up, and
  records already held are passed over before their signatures are checked: seconds, the same results. And, as 0136
  bounds operations, a workspace keeps at most 50,000 records of who people are (identities' events, vouches,
  signing keys, servers' marks): the batch that would pass it is refused, the device saying so once. Only a
  workspace flooded past it reaches it, and there, as with 0136's operations, devices may hold different subsets.

## Merging

- **A change kept out is kept out where the other side moved the file.** Where one side renamed a file (the same
  content under a new name, or `Kuraa-Moved`) and the gate refused the other's change to it, the change was carried
  to the new name before the files kept were set, and came in there as no one's change, on every device alike. Now
  that rename is not followed for the change; the file at the new name is as the mover has it, and the merge says it
  kept it, so a device making the merge again plainly takes its word. A refused move still carries the other's
  change. Merge version 8 is in no release yet, so this is part of it. Not done: a gate judging a merge made by a
  device on an older version still accepts one that carries such a change (its refusal does not follow the rename).

## The host

- **A save keeps the file's permissions.** Each save wrote a new file and renamed it over the old, with the default
  permissions: a script edited in the app was committed as not executable for everyone, and a file only its owner
  could read became readable by others. Every whole-file write in the workspace takes the mode of the file it
  replaces; a space's commit records an executable file as one, brings that to other devices, reads files without
  following links and refuses a link in a file's place (it followed it before).
- **A space's file never lands on the workspace's own branch after a failure.** A document made in a folder fewer
  read forgot its space before the commit into it was made, so a retry committed it for everyone, and its
  companions were never committed. The space is forgotten once the commit is made, the companions in it; and a move
  to fewer readers commits into the space first, then takes the file from where it was, so a half-done move leaves it
  where it was or in both, never in neither.
- **A change the app makes to an open document never takes back others' edits.** On a device not leading a
  session, a header, title, bibliography or reference change told the room the file's new text, which lacks the
  leader's edits not yet written, and the difference removed them for everyone. Such changes are made to the room's
  own text now, and a change from outside is taken as a difference only where the room's text is the file as last
  seen.
- **What is written for a space's readers is never committed for more.** A commit on the workspace's own branch at a
  space file's path (git leaves out what it ignores, and writes over it) replaced the private file, and an open room
  then committed its private text to everyone. Before the branch moves, such a file is kept in its space as
  `<name>.conflict-<commit>.md`, the same name on every device, with what this device holds of it, and its room is
  closed, its people sent there. And a room remembers the space it was opened for: if its file becomes readable by
  more, its text is kept in that space, never written or committed for them. `git merge --no-overwrite-ignore` was
  not used: any ignored file of one's own (an `.env`) that a commit adds would stop every sync.

## The Library

- **A note's change reaches a linked document as it is now.** A note changed in the reference library was merged
  with the document's last commit and written over the document, taking away whatever was typed since (up to five
  minutes of it), committed as *From Zotero*. It is merged into what the room holds now; what goes back to the note
  is still only what is committed, and never a conflict. Linking a document being typed in commits the typing first.
  Only one document per note is kept in step (a copy naming the same note is left alone and said to be, where two
  took turns writing over the note every minute), and the links kept change one at a time, so a round waiting on a
  library no longer undoes a link made meanwhile.

## The server

- **Nothing lasting from a shared computer, and nothing lasting without the passkey lately.** Any signed-in session,
  one on a shared computer too, could add or remove a passkey or approve another browser: whoever sat down at a
  library computer left signed in could make a passkey of their own on that person's seat. A session on a shared
  computer may do none of these, nor keep a key or a sealing but the one it signed in with; elsewhere they need the
  person's passkey used, with user verification, in the last five minutes (signing in counts, or **Confirm it's
  you**, `/auth/api/confirm`). Removing a passkey signs out where it signed in.
- **The sign-in page shows again.** Since the page's shared modules (0196, step 6), its import map is an inline
  script its own policy lets in by its hash; the server sent a policy of its own with no hash (a browser holds a page
  to both) and served nothing under `/auth/shared/`, so from v0.19.0 the sign-in page was empty on every server. The
  server's policy takes the hashes the built page names, and the shared modules are served.

## The hub

- **Preferences keeps no flag's setting.** Preferences shows what applies, the flags over what is saved, and sent all
  of it back, so changing one thing kept `--allow-network`, `--allow-write` or `--workspaces` for every later start
  without the flag. Saving keeps the stored value of every setting a flag gives, whatever is sent; in Preferences such
  a setting is shown and cannot be changed, beside its "Set by" note.
- **An empty access code is refused.** `--token ''`, or `KURAA_TOKEN=` left blank in a service's file, was kept as
  the token, and git with no password, or a room with no code, matched it. `kuraa-host` and `kuraa-server` stop at
  start saying so, a hub is not made with one, and nothing matches an empty token.
- `pnpm lint` leaves out other chats' worktrees (`.claude/worktrees/`).

## Not done

The audit's report has the rest, ranked, with where each is. Among them, next:

- Signing out (everywhere else too) leaves the session's open WebSockets connected (server); a code-only update
  that fails after starting is never rolled back (desktop app); recovering in a browser garbles a name not in ASCII;
  a certificate near its end stops the server starting when Let's Encrypt cannot be reached. *Done in [0226](0226-what-the-audit-found-next.md).*
- The peers: no backpressure on a link's messages; run outputs bounded per item, not in total; room leadership from
  each device's own connections (two leaders under partial connectivity). *Done: backpressure and outputs bounded in total in 0226, the lead of a session in 0246.*
- The host: `bringSpace` writes over a space file edited outside the app; a clean room on a deleted branch stops
  every sync; rooms keyed by the path as typed (two rooms on one file where case is ignored); a merge's message
  past Linux's limit for one argument; the merge signature leaving out types without `merge`. *Done in [0226](0226-what-the-audit-found-next.md).*
- Running and rendering: a session that fails to open retried for every queued chunk, each one's output replaced by
  the error; no host-wide limit on renders; a comment able to put raw Word XML in an export. *Done in [0226](0226-what-the-audit-found-next.md).*
- The client: changing the host address reverts name, email and colour; Document settings lost when the editor
  reopens; a renamed document losing its place; a read-only document still sending header edits. *Done in [0226](0226-what-the-audit-found-next.md).*
- Refactors: one commit builder for the six places that build commits by hand; `host.ts`, `node.ts`, `identity.ts`
  and `App.vue` split; one checked shape and bound for every message a link takes; a store for the JSON files read,
  changed and written with nothing keeping them in turn. *Done: the files split (0226), one commit builder (0623), messages checked once (0621), JsonStore (0338).*
- Components: the Word comments of a render to `render-pandoc`, a device's PDF annotations to its component, one
  reader of a PDF's text (format-pdf's), and the host leaving `pdfjs-dist` and `pdf-lib`; the Pandoc helpers the host
  imports through the type (0207); Mermaid passed in by the shells; the sync contract narrowed and given a
  credential before 0196 publishes it. *Done: 0242 steps 1 to 5; the sync contract narrowed by 0245 and given a credential by 0422.*

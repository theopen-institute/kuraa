---
status: done
area: render
---
# 0328 · Publish, a feature

> Follows the second review of the core (3 December 2026, kept outside the repository): its section 2, the last row
> left, "the Publish dialog, before 0268 grows". Interprets [0268](0268-pages-published-from-a-server.md) (pages for anyone with a link)
> as [0317](0317-history-a-feature.md) did History.

**Status: built.** The owner, on the review's last item: *"merge and continue"*.

## Why

The Publish dialog was the core's (`PublishDialog.vue`, its words, and Publish… in the document's menu, written into
`DocumentMenu.vue`). 0268's next steps (a password, a folder as a site) each grow that dialog. Grown in the core, it
would be harder to move later, and nothing in it needs the core: it lists a document's pages, publishes, updates and
unpublishes them, and says why not.

What does need the core stays there. Publishing is a signed change to the workspace's policy (`publish` and
`unpublish` ops, by this person's key); who may make it is the policy's (`mayPublish`); the pages are served by the
workspace's servers. A feature given a way to make policy ops would be given a way to change who reads what. So the
core keeps all of that and offers the feature only the four calls its dialog makes.

## What is built

- **`CoreHost.publications`** (`PublicationService`, feature 4.3, unreleased): `offered()` (the workspace is shared
  through a server, where Publish… is offered at all), `list(path)`, `publish(path, update?)` and
  `unpublish(path, id)`, each answering with the document's `Publications` (its `PublishedPage`s, whether this person
  may publish it, or why not). Each call is the host's routes as before (`/api/publications`); the host refuses what
  this person may not do, saying why. `Publications` is now the one shape of it: the host's `PublicationsInfo` and the
  client's are the contract's.
- **`@kuraa/publish`**, on by default: a client half with the dialog (a `dialog` panel about the document) and Publish…
  in the document's menu where `offered()`. The dialog, its words and its test ids are as they were; its errors are
  said in the feature's own line (`ctx.explain`), and while a change is being made it is held open (`holdOpen`).
- **The core drops** `PublishDialog.vue`, its words (`S.publish`), and the menu item and its event.

## What stays

The policy ops and their checks (`peers.ts`: `publications`, `publish`, `unpublish`, `mayPublishHere`), the routes,
and serving pages on the servers. 0268's later steps add to the service (a password given with `publish`) and to the
dialog, each in its place.

## Contracts

- **Feature 4.3** (unreleased, with 0317, 0319, 0320, 0322): `CoreHost.publications`, `PublicationService`,
  `Publications`, `PublishedPage`. An addition.

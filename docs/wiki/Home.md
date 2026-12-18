# Kuraa

The details behind the [README](../../README.md): how Kuraa is used, run and built.

Kuraa is a git-backed editor for collections of Pandoc Markdown and R Markdown files, and the source
files around them (R, Python, YAML, BibTeX, LaTeX and more), with live co-editing. PDFs in the
workspace are shown as they are.

The files in git are the source of truth. A host process holds the working tree, relays live edits
between clients (Yjs over Hocuspocus), writes them back to the files, commits them with everyone
who edited as a co-author, and merges changes made outside the app into the live session. Every
page of a workspace is told when its files change, whatever it shows, through a change feed beside
the rooms ([0204](../decisions/0204-a-change-feed-for-every-page.md)), and when its devices, your
backups or its downloads do ([0622](../decisions/0622-devices-backups-and-downloads-on-the-change-feed.md)). A workspace stays an
ordinary git repository that works with git, RStudio or any text editor. Departures from the
design doc are recorded in the [decision records](../decisions/).

## Using it

- [Using Kuraa](Using-Kuraa.md): the editor, the sidebar, views, importing, settings
- [Rendering](Rendering.md): HTML, Word, PDF and EPUB
- [Running R chunks](Running-R-code.md)
- [Working together](Working-together.md): on several devices, owners, admins, permissions and spaces
- [A personal backup](Personal-backup.md) on GitHub, GitLab or any git server
- [The desktop app](Desktop-app.md)
- [Known limits](Known-limits.md)

## Running it

- [Running a host](Running-a-host.md): `pnpm host` and its options
- [Many workspaces: a hub](Workspaces-and-hubs.md)
- [Servers](Servers.md): one that updates itself, and one in your workspaces; looking after one is
  [Running a server](Running-a-server.md)
- [The policy](Policy.md): who is in and who may do what, how every device works it out, and how it
  travels between them
- [Keys and codes](Keys-and-codes.md): every key and code Kuraa makes or uses, where each is kept, and what it does

## Building it

- [Developing Kuraa](Development.md): requirements, `pnpm dev`, checks and tests, the packages
- [Making components](Making-components.md): a feature's manifest, its parts, the points it contributes to, routes,
  `may`, scope and the fakes for its tests
- [Releasing](Releasing.md)

These pages live in the repository, in `docs/wiki/`, and are changed there with the code they
describe; `node dev/scripts/publish-wiki.mjs` copies them to the GitHub wiki.

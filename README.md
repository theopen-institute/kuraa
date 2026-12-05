# Kuraa

**A writing app for long work done together.** Write in Markdown and R Markdown, edit live with
other people, arrange chapters on a corkboard, cite from your bibliography, and export to Word, PDF,
HTML or EPUB. Everything you write is a plain file in a folder that git keeps, so your work is never
locked inside the app.

![Writing a chapter in Kuraa](docs/images/writing.png)

## What it does

- **Formats as you type.** There is no markup to look at unless you want it: type `**bold**` or
  `## ` and it is formatted as you go. The Markdown itself is one click away.
- **Writes together, live.** Several people can type in one document at once, each with their own
  cursor. Every change is saved, and a version is kept with everyone who made it named.
- **Arranges long work.** See a folder of chapters as index cards or as an outline, give each one a
  synopsis, label and status, and drag them into order.

  ![A folder of chapters as a corkboard](docs/images/corkboard.png)

- **Cites and exports.** Type `@` to cite from your bibliography or your Zotero library. Export a
  document, or a whole folder compiled into a book, to Word, PDF, HTML or EPUB, and see a preview
  beside the text as you work.

  ![A chapter and its export preview side by side](docs/images/export.png)

- **Works on your devices, with no server.** A shared workspace syncs directly between the computers in
  it, and keeps working while you are offline. A server is optional, for when you want
  one that is always on.
- **Runs your code.** R chunks in R Markdown run in a sealed container, and their results show in
  the document.
- **Fits around the rest of your work.** Import from Word, Scrivener, Notion or Obsidian. Read and
  annotate PDFs, send documents to a reMarkable tablet, or have a document read aloud. A workspace is
  an ordinary git repository, so RStudio, any text editor or git itself can work on it too.

## Get it

Download the desktop app for macOS, Windows or Linux from the
[latest release](https://github.com/theopen-institute/kuraa/releases/latest). It updates itself.

Kuraa is an early prototype, under heavy development. So far only the macOS app has been
tested; the Windows and Linux ones have not yet been run on those systems.

## Learn more

The [wiki](https://github.com/theopen-institute/kuraa/wiki) has the details:

- [Using Kuraa](https://github.com/theopen-institute/kuraa/wiki/Using-Kuraa): everything the editor does, and every setting
- [Working together](https://github.com/theopen-institute/kuraa/wiki/Working-together): sharing, devices and permissions
- [Servers](https://github.com/theopen-institute/kuraa/wiki/Servers) and [Running a host](https://github.com/theopen-institute/kuraa/wiki/Running-a-host): running Kuraa
  for a team, or in a browser
- [Developing Kuraa](https://github.com/theopen-institute/kuraa/wiki/Development): building it, testing it and how the code is laid out

Why Kuraa works the way it does is in its [decision records](docs/decisions/).

# Using Kuraa

## Settings

**Settings…** in the menu's **You** section, or ⌘, (Ctrl+,) or ⌥⌘, (Ctrl+Alt+,), opens
one window in a browser and in the desktop app (where it is also in the app menu on a Mac, and
in File elsewhere), in two parts ([0060](../decisions/0060-one-settings-window.md)); a page opened in it (a person in
the workspace, a component) goes back with its **‹** link, a mouse's back button, or on a touch screen a
finger drawn in from the window's left edge ([0992](../decisions/0992-back-in-settings-by-a-swipe.md)). **You**:
your name, email and cursor colour, kept on this device (not synced) and saved as each is changed; your key
on this computer and your devices ([0433](../decisions/0433-your-devices-and-a-device-removed-comes-back.md):
your devices by name with **Remove…** (from the device that has your identity key: another names that one instead,
[1095](../decisions/1095-a-device-removed-where-it-can-be.md)), **Add a device…**
(another computer or phone, or a browser on a server) under them, and **Sign out…** beside You's name, where the
device keeps several people; then **Your identity key**: whose it is and where it is kept
([0772](../decisions/0772-your-identity-says-where-it-is-kept.md)), your recovery key (while it is on this device only, a warning saying so, with **Save it…**,
[0577](../decisions/0577-the-recovery-key-in-the-key-store.md), [0760](../decisions/0760-the-recovery-key-said-under-your-identity.md)), **Recovery options…**, a dialog asking what happened and doing it
([0759](../decisions/0759-recovery-options-asked-in-a-dialog.md)), and, folded, signing in here from another device (only on a device with no
identity yet) and the keys, [0484](../decisions/0484-your-name-chosen-where-you-export.md)); your identity's key is kept in the system's key store, the Keychain, Credential Manager
or the Secret Service, on that device only, never in a file (and with it the device's own keys, which sign your changes
and open your settings, [0576](../decisions/0576-this-devices-keys-in-the-key-store.md)), and read only for something you do with it (adding,
moving or removing a device, approving a browser, copying your identity), once your device has asked that it is you:
Touch ID or your Mac's password, Face ID or the passcode, Windows Hello; nothing else Kuraa does asks
([0578](../decisions/0578-you-confirm-it-is-you-before-your-identity-signs.md)); where the app has no key store, it is kept until Kuraa closes,
so copy your identity and paste it when something asks for it, as a device without the key does,
[0454](../decisions/0454-one-place-holds-your-identity.md)); and, where the app does not run the host itself, the host address and
access code. **Error logging**, where this device runs its host ([0936](../decisions/0936-reports-of-what-went-wrong.md),
[0953](../decisions/0953-a-testers-reports-of-20-december.md)): *Send reports automatically each day and after a crash*, off
unless turned on; while it is on, *Send to*: one of your servers that takes reports (its owner turned that on), or
*Other…*, an address typed. Turned on with none chosen, they go to the server keeping your identity, else the first of
your servers listed, else Other… asks for an address. Yours on every device of yours, and where you chose none, the
server keeping your identity's where it sends its people's there; and **Send a report…**, also in the Help
menu: *What happened?* (optional), then **Send**, which gives a code to name in an issue, or **Save as file…**, the report
as JSON to read and send yourself. A report holds the end of this device's logs, the app's last errors and warnings,
the device's name and release, and the names of the workspaces open, with how each stands in counts (its files, versions and records) where you sent it yourself: they name workspaces, files and devices, never
what a document says, and your home folder is said as `~`. On a device several people use, it holds none of the
others' lines ([0998](../decisions/0998-a-report-holds-its-persons-lines-alone.md)). It is encrypted to the server's key and kept there 30 days. **This computer’s host**, wherever the host listens only on this computer: where new workspaces go, and, under
**Advanced**, the starting points for finding other computers on a private network, and how soon edits are written
and versions saved. Its settings for running code (whether it runs, and whether Podman is ready for it, whether
documents may install packages and download tools, and under **Advanced** the limits on each document's code, what a
workspace can ask for and where packages and tools are kept) are in **Settings › Running code**, applied the same way. A value that is wrong is refused, saying what. Saving reopens every workspace
with them, committing pending edits first, at the same address and access code, and the page reloads.
A flag given at start wins over its setting, and the window says so. The desktop app keeps them in
`preferences.json` with its data, `pnpm host` in `settings.json`, `pnpm dev` in
`.dev-workspaces/settings.json` ([decision 0047](../decisions/0047-browser-equals-desktop.md)).
**Look for updates automatically**, on unless turned off, where something on the device looks (the desktop app for a
newer release of itself, a host with a Components folder for newer components): off, Kuraa asks GitHub for neither
until you ask ([0964](../decisions/0964-looking-for-updates-turned-off-and-the-source-linked.md);
[The desktop app](Desktop-app.md#updates)). Kept as it is changed, nothing reopened.
At its foot, **Disk use**, for the host's owner: what each workspace takes on this computer's disk, its folder (with how
many files), its history (with how many versions, and the encrypted copy of it kept for the other devices) and Kuraa's
records for it (with how many records), the whole, and how much is free on the disk, and on a device with no Trash (a
phone) what it keeps of workspaces deleted or taken off, for thirty days, and the packages, tools and caches Kuraa keeps beside your workspaces; added up from the disk each time
Settings opens ([0742](../decisions/0742-disk-use-in-settings-host.md),
[0895](../decisions/0895-a-testers-fifth-round-later-reports.md)). Each workspace kept those thirty days has a **Put back…**:
its folder goes where you choose (on a phone, among the others), and it is in your list again
([1131](../decisions/1131-ten-more-open-questions-built-or-closed.md)). Histories whose folder is gone from this computer, deleted or moved
outside Kuraa, are listed there too, each with where its folder was, its versions and its size. **Put back…** makes the folder again where you
choose, with your files as they were in the last saved version, and the workspace is in your list again: syncing where you
are still in it, else as a private copy ([1068](../decisions/1068-a-history-put-back-as-a-folder.md)). Nothing removes one
until you press its **Remove…**, which moves it to the Trash (on a device with none, it is kept for thirty days), as it may be the last
copy of what was in the folder ([1066](../decisions/1066-the-state-folder-sorted.md)). Above it, **Past versions of large files**: *kept on this
device* (the full history: every device's default, phones too), or *fetched when opened* (the current content),
experimental, and said so in its option, under it while chosen and in Health
([0803](../decisions/0803-past-versions-fetched-when-opened-experimental.md)). It is each person's: where several
people are signed in on the device, each one's choice holds for their own workspaces alone
([0831](../decisions/0831-what-the-core-audit-of-15-december-found.md)). Kept,
the device is a whole copy of what it reads. Fetched when
opened, it lets go of earlier versions of files of 1 MB or more once a device that keeps the whole history and can read it
(someone's computer, or a server of a workspace that is not sealed:
[0868](../decisions/0868-sealed-packs-on-refs-of-their-own.md)) has shown it holds them, fetches one back when it is opened and keeps it for 30 days after it was
last opened (each workspace says how many it keeps so, with *Let them go now*); the files as they are now, and the
history itself, always stay. Either way, in a sealed workspace the device carries, sealed and whole, what others read
there, which it cannot open ([0829](../decisions/0829-carrying-apart-from-past-versions.md)). Such a device takes others' history without those earlier
versions, and passes its own on to another such device ([0769](../decisions/0769-packs-that-leave-past-versions-out.md)). Changed
back to *kept*, it fetches them all back, as it does at once for a space it no longer reads. With no such device
reached, it keeps its past versions. Keeping a whole copy is the workspace owner's to see to: the workspace's Health
alone says which devices keep the whole history, and warns when none is known to while devices have let versions go,
when one answered wrongly for what it holds, and what could not be fetched back
([0756](../decisions/0756-past-versions-of-large-files-fetched-when-opened.md),
[0771](../decisions/0771-one-whole-copy-not-warned-of.md), [0773](../decisions/0773-no-whole-copy-warned-of-only-where-relied-on.md)).

**Acknowledgments**, last in the list, names the open-source projects Kuraa is built on
([0267](../decisions/0267-acknowledgments-in-settings.md)) and, above them, Kuraa's own licence with a link to its
**Source code** ([0964](../decisions/0964-looking-for-updates-turned-off-and-the-source-linked.md)), and in the app
and on a server, **All licences**: the licence of everything it carries, in full
([0965](../decisions/0965-each-copy-carries-its-licences.md)).

## Writing

Type markdown (`**bold**`, `## `, ```` ```{r} ````, `[text](url)` and so on) and it is formatted as you type;
Backspace straight afterwards undoes the conversion. After ```` ``` ```` the diagrams and the chunks that run here are offered,
and with a letter more the languages: Tab takes the first, the arrows another ([1134](../decisions/1134-ten-more-open-questions-lists-chapters-and-openings.md)). The full list is in
[decision 0008](../decisions/0008-markdown-cues.md). To write the markdown itself, set **Open documents as** to
**Markdown source** in Settings › Editor ([1019](../decisions/1019-documents-open-as-formatted-text-or-source.md)). Or use the **formatting bar** over the text, shown at first,
each button's keys in its tooltip, and hidden or shown again from the document's ⋯ menu
([decision 0396](../decisions/0396-a-formatting-bar-over-the-text.md)). It fades while you type and comes back when you
move the pointer, select text or leave the text; **Fade the formatting bar while you type**, in Settings › Editor,
turns that off ([decision 0525](../decisions/0525-a-quiet-formatting-bar.md)). Right-click the text for
its menu: the spelling of the word (in the desktop app), **Cut**, **Copy** and **Paste**, then what can be done with
the text selected (**Comment**, **Inline**, **Code**, **Read from here**), **Split here** (what follows goes into a new document, [1134](../decisions/1134-ten-more-open-questions-lists-chapters-and-openings.md)), and in a table its rows and columns; hold ⇧
for the browser's own menu. With text selected, a ＋ bubble in the margin beside it comments on it too (⌥⌘M). On a
touch screen what can be done with a selection is in the bar at the foot, and there is no ＋ bubble
([decision 0791](../decisions/0791-the-texts-right-click-menu.md), [decision 0987](../decisions/0987-codes-on-a-phone-as-comments-are.md)).
A comment can have *italics*, **bold**, `code` and links, typed as in Markdown. One of yours is moved from the margin into
the text, and back, by **Show in the text** and **Show in the margin** on it ([1152](../decisions/1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md)).
**Resolve**, on a comment's thread, puts it away for everyone: gone from the text and the margin, and kept in the
Comments panel under *Resolved*, with **Reopen**. A reply reopens it too. Whoever may comment may do either.
A code is shown in the right margin by its name, beside its passage. On a phone, where the margin has no room for a
name, a coded passage has a **#** beside it (**#2**, **#3** where it has several
codes): tap it for a card that names each code and who coded it, with **Remove**, **Everything coded …** and **Add a
code**, as a comment's bubble opens its thread. Where a passage has both, each card shows the other's too
([1150](../decisions/1150-ten-more-open-questions-pictures-codes-and-licences.md)). On a touch screen of any size, coded
passages are tinted in their code's colour. A document can be typed
in, the bar over it, as soon as its text shows, even while it is still connecting to a server far away
([decision 0653](../decisions/0653-typed-in-as-it-opens.md)). In the app, or a browser on the computer Kuraa runs on, the
page starts with the files and the documents as you left them, and a Markdown document can be typed in before Kuraa has
finished starting; if it was changed elsewhere meanwhile, what you typed is merged with that, and where both changed
the same words both are kept, side by side, for you to choose
([decision 1100](../decisions/1100-the-page-starts-as-it-was-left.md)), also where the app was swiped away
([decision 1103](../decisions/1103-the-page-kept-before-it-is-left.md)). Lists numbered by letters
or Roman numerals in a file (`a)`, `(ii)`, `B.  `, `#.`) are lists in the editor as they are to Pandoc, and keep their
numbering; a paragraph you type starting `a) ` stays a paragraph, and is saved so that Pandoc reads it as one too
([decision 0522](../decisions/0522-lettered-lists-as-pandoc-reads-them.md)).

**A document included in another**, by Quarto's `{{< include _methods.qmd >}}` on a line of its own, is a box naming it: a click opens it, the cursor in it shows the line to change, and it follows the document as it is renamed or moved ([1157](../decisions/1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md)). What you export has the document's text there ([1158](../decisions/1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md)). A Quarto document (`.qmd`) opens as any other, and is exported with its code shown, not run.

**Links between documents**: type `[[` and a title (each document listed with its icon), or **Link to document…** (⇧⌘L) with words selected. A link
names the document by an id in its header (`[words](doc:k7f3q2)`), so it still works after the document is renamed or
moved ([decision 0182](../decisions/0182-links-between-documents.md)). Every document made in Kuraa is given its id as
it is made, Links on or off (`kuraa-document-id:` in its header), and a copy one of its own, made in Kuraa or outside it
(in Finder, say); a notes workspace, whose notes are named by their files, gives none
([1000](../decisions/1000-what-the-review-of-21-december-found.md), M6). A PDF, or another file shown in Kuraa, is found by its
name after the documents, and given an id too, kept beside it ([1156](../decisions/1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md)). To see which documents link to the one open,
choose **Linked from** in its ⋯ menu: a panel beside it lists them, each opened by a click, and keeps up as
documents change. Where your computer holds other workspaces,
Link to document… lets you choose one and link to a document of it: the document is **imported**, a copy of it
as it was last committed there, kept in `.kuraa/imports/` and read by everyone in this workspace (an admin can
narrow that with Permissions…), whether or not they can read the other workspace. The copy is read only here, says
*Imported from …* and as of when above it, and is not changed when the document changes there. Where your computer
holds that workspace too, the banner says when the document has changed there, and **Update** (for someone who may
change the copy) takes it again as it is there now. Your comments on the copy, on a passage or on the whole of it (not your codings), go to the
document in the other workspace too, as yours there, from any computer of yours that holds both workspaces; take
one away here and it goes there too
([decision 0415](../decisions/0415-documents-imported-from-another-workspace.md)).

Figures, tables, equations, sections and theorems are numbered as Quarto numbers them: give one a label
(`![The harbour](harbour.png){#fig-harbour}`, a table's caption ending `{#tbl-counts}`, `$$` … `$$ {#eq-energy}`,
`# Arrival {#sec-arrival}`, `::: {#thm-line}`, a block of code ```` ```{#lst-query .sql lst-cap="Customers"} ````; an image's **Label…**, a table's **Caption…**, the field after a math
block's *math*) and refer to it as a citation, `@fig-harbour`, which reads *Figure 1* in the editor and in every
render; `@` offers what the document numbers first. Images in a `::: {#fig-views}` div are a figure of figures,
lettered (a), (b). A heading marked `{-}`, as not numbered, is not counted, and a reference to it says its title ([1117](../decisions/1117-ten-more-open-questions-choosing-searching-and-moving.md)); the header's `lof: true` and `lot: true` list the figures and tables at the start, and its `crossref:` says what each is called, as Quarto's (`fig-title: Fig.` in a
caption, `fig-prefix: fig.` in a reference, `title-delim`)
([decision 0501](../decisions/0501-numbered-figures-tables-and-equations.md)).

Callouts, theorems, proofs and epigraphs are blocks of their own: type `::: note` (or `tip`, `warning`, `caution`,
`important`), `::: theorem` (or `lemma`, `corollary`, `proposition`, `conjecture`, `definition`, `example`,
`exercise`, `solution`, `remark`, `algorithm`), `::: proof` or `::: epigraph` and press Enter, or put the selected paragraphs in one with the formatting
bar's **Box**. A callout is a box in its colour under its title (click the title to give it one of its own); a theorem
is numbered, **Theorem 1 (Line).**, and referred to as `@thm-…` (click its line to name it); a proof ends with ∎; an
epigraph is set to the right, its last paragraph saying whose it is. The file keeps Quarto's divs
(`::: {.callout-note}`, `::: {#thm-line name="Line"}`), and every render draws them as the editor does
([decision 0498](../decisions/0498-callouts-theorems-proofs-and-epigraphs.md)). Components may add kinds of callout of
their own, offered after these and made by their names (`::: claude`); a callout of a kind no component here adds is
still shown as a box, in grey, named by its kind, and kept as it is
([decision 0906](../decisions/0906-callout-kinds-components-add.md)). Outside Kuraa, Quarto and Pandoc know only their
five, and show any other kind as plain text.

What the document makes from itself can be put where you want it: `::: references` and Enter for the works cited
(`::: {#refs}` in the file), `::: contents` for its headings, `::: figures` and `::: tables` for its numbered figures
and tables, `::: glossary` for a glossary, `::: index` for an index. Each is shown in place as it will be rendered (a click on an entry goes to
it), under its title: what you write in it, else *Contents*, *References* and so on, unless a heading is just before it.
A glossary holds terms and their meanings, typed as a term on its line and then `: ` at the start of the next; renders
sort them, and `@gls-mean-free-path` refers to one by its words
([decision 0499](../decisions/0499-references-contents-and-glossary-where-written.md)).
An index lists the words marked for it: select them and press ⌥⇧⌘X. The file has `[harbour]{.index}`, or
`[the old harbour]{.index entry="Harbour, old"}` to list them as something else. A PDF gives each one's pages; other
formats link to its places ([1159](../decisions/1159-twenty-more-open-questions-books-fonts-and-an-index.md)).

Citations are typed as
Pandoc writes them (`[@smith2020, p. 3]`, `@smith2020`); typing `@` offers the keys of the
bibliography the header names, and citations show as "Smith 2020", a key the bibliography lacks
marked. Move or rename the document or its bibliography's file, and the header still names it
([1149](../decisions/1149-ten-more-open-questions-bibliographies-and-back.md)). With your Zotero API key added in Settings › Connections, under *Library*, `@`
offers your libraries too (*From Zotero*; switch off any you do not cite from on the **Library**'s page, under *Library sources*,
[decisions 0427](../decisions/0427-run-kits-kinds-become-brokers-points.md) and [0667](../decisions/0667-library-sources-listed-with-the-library.md)): taking an item copies its entry into the
workspace's own bibliography, `.kuraa/references.json`, which every document reads (Kuraa gives it to Pandoc before
any the header names; to render by hand, add `--bibliography .kuraa/references.json`) and no header names
([decision 0195](../decisions/0195-the-workspaces-own-bibliography.md)), so everyone renders the document
with or without Zotero; the key stays on your computer. A CSL JSON file on your computer, which any reference
manager exports (Zotero with Better BibTeX keeps one up to date; EndNote and Mendeley export one), is a library too:
enter its whole path in the *CSL JSON file* row there. Kuraa only reads it, again whenever the library is updated, and
the path stays on that computer. The sidebar's **Library** (in the menu of the sidebar's header, beside the workspaces: it is yours, the same in every workspace) browses them (collections;
an item clicked shows it whole in the main area, its details, abstract, notes and files, its PDF beside them
([decision 0179](../decisions/0179-an-item-whole-in-the-main-area.md)), and **PDF** on its row opens that at once ([1131](../decisions/1131-ten-more-open-questions-built-or-closed.md)); **Cite** or dragging, **Open in Zotero**, an item's notes read, edited in
place in a window (in Zotero only), copied into the workspace or linked into it, a note that is no item's opened as a page by its title and a saved web page (a snapshot) as a page ([1155](../decisions/1155-twenty-more-open-questions-web-pages-versions-and-first-words.md)), the open document linked to
a note, a new note made from the document open) and offers to update cited
entries that have changed in Zotero. A document linked to a note (`kuraa-zotero-note:` in its header, [0207](../decisions/0207-metadata-across-formats-and-kuraas-own-fields.md)) is kept in
step with it both ways by the computer that linked it: changes in Zotero merged in, committed changes sent
back only from the version last in step, never what a note cannot hold
([decision 0177](../decisions/0177-reference-libraries.md)). With your reMarkable paired in
Settings › Connections, under *Tablets* (a one-time code from my.remarkable.com; the pairing stays on your
computer), a document's or a folder's Export offers **Send to reMarkable**: the document or book rendered as a PDF and added to
`Kuraa/<workspace>/` on the tablet, named by its title and when, saying in the PDF where it came from;
Kuraa adds only to that folder, and nothing of the tablet comes into the workspace. What you highlight
there is shown to you alone, underlined in the document and listed in the Comments panel (*From your
reMarkable*), and so is what you write by hand, its drawing beside the words it is on or next to;
**Keep** makes one a highlight, or a comment with the drawing, of yours, which others see. The Comments
panel's **Send to reMarkable with comments** sends the document with its comments drawn in. **Tablets**, in
the menu of the sidebar's header beside the Library, shows the tablet's whole library: a PDF or a notebook opened
from it is read from the tablet, in a tab of its own, and never put in the workspace
([decision 0181](../decisions/0181-devices.md), [0233](../decisions/0233-the-devices-view-is-for-browsing.md)). Above a
notebook opened there, **Copy into …** (a copy, yours to edit) and **Link into …** (kept in step with the tablet)
ask which folder of the workspace it goes into; that is where a notebook is brought in, not Import…
([decision 0569](../decisions/0569-a-notebook-brought-in-from-devices-only.md)). **↔** beside the tablet's name links all of it to a folder of the
workspace (*My reMarkable*), and **↔** on a folder's row links that folder: what is in it comes in, and is renamed,
moved and taken away as it is on the tablet, notebooks as linked documents, PDFs and EPUBs as small documents naming
them (**Open the PDF** in the bar above one shows it from the tablet, [decision 0668](../decisions/0668-a-tablets-pdf-opened-from-its-document.md)). With *Change it from Kuraa* on (below), what you change in that folder goes to the
tablet: a document or folder renamed or moved is renamed or moved there, one deleted goes to the tablet's trash, and a
document you make there becomes a notebook with your typed text; if the tablet changed it too, the tablet's version
is kept. With it off, what you change there is put back as the tablet has it. A document moved out of the folder is
no longer part of it (its notebook stays linked on its own). The folder's row says where it is linked, as Settings › Workspace does, with **Unlink**, which leaves its documents as the workspace's own copies;
only the computer you linked it on keeps it in step, and the same for a notebook linked alone; your others, and anyone
else's, leave it to that one ([decision 0465](../decisions/0465-a-tablets-folder-linked-whole.md), [0967](../decisions/0967-a-link-kept-by-the-computer-it-was-made-on.md)). PDFs and EPUBs dragged from your
computer onto a folder of the tablet there, or onto its name for the top, are added in that folder, named by their files,
each of up to 256 MB ([decision 0720](../decisions/0720-files-dropped-on-a-tablets-folder.md), [1157](../decisions/1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md)); **Add files…** on either chooses them instead. **⋯** on a row there renames it or moves it to another folder, and **Trash**, last, lists what is in the tablet's trash, each with **Put back** ([1134](../decisions/1134-ten-more-open-questions-lists-chapters-and-openings.md)). Changing the tablet from Kuraa (writing on its pages, making
folders, adding files, renaming and moving things, its trash, changing a linked folder) is off until you switch it on in Settings › Connections, under *Tablets*. In a browser signed in to a server, you pair it in
your server device there, the pairing kept on the server, which can read it (a server's owner can turn this
off, setting the reMarkable **Always off** for the people using it ([0950](../decisions/0950-who-uses-a-server-from-a-browser.md)); [decision 0385](../decisions/0385-a-seat-keeps-its-persons-devices.md), [0427](../decisions/0427-run-kits-kinds-become-brokers-points.md)).

A site of yours can be kept in a workspace whole. With your Ghost site's address (the one Ghost Admin opens at) and the
Admin API key of a custom integration given in Settings › Connections, under *Sites* (both stay on your computers),
**New workspace for …** there makes a workspace, links the site to all of it and opens it
([1086](../decisions/1086-connections-a-line-each.md)). **Linked sites**, in Settings › Workspace, links it to a folder of
the open workspace instead, or, while that is still empty, to all of it
([1085](../decisions/1085-once-each-and-said-plainly.md)). The place then holds
the site: its posts in *Posts*, each in the folder of the year it was published, its
pages in *Pages*, and, with **Drafts too** ticked on the link's line in Settings › Workspace, its drafts in *Posts/Drafts*
([1108](../decisions/1108-ten-open-questions-answered.md)), each a document whose header carries the post's status, tags (as keywords), excerpt (as synopsis),
authors and date, with its images kept beside it (Unsplash photos chosen in Ghost among them) and Ghost's own record of it (its HTML, its Lexical, every field)
among them; and the site's details, settings, tags, staff (without their addresses), newsletters, tiers and offers in
*Site*. Members are not read. The site decides what they say: what changes there comes in every fifteen minutes, or
when you press **Sync now**, and what you change in those folders is put back; the place's other folders are
left alone, so a workspace linked whole holds other writing too. Only the computer you linked it on keeps it in step
([0967](../decisions/0967-a-link-kept-by-the-computer-it-was-made-on.md)); its documents are read only on every device, and for
everyone in the workspace ([1152](../decisions/1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md)); **Unlink** leaves the
documents as the workspace's own, or, with **Also delete its documents here** ticked, deletes them with the link, and
nothing you put among them ([decision 0873](../decisions/0873-a-site-linked-whole.md)).

Paste or drop an image to keep it with the document, in its own folder (`report.md.files/`,
not shown in the file list, renamed, moved and deleted with it, references following): a dialog shows
how large it is, lets you make it smaller, and says what it removes from the file, such as where a photo
was taken ([decisions 0108](../decisions/0108-images-in-git.md), [0109](../decisions/0109-a-documents-own-files.md)).
**Files…**, in the document's ⋯ menu where it keeps any, lists them: open one by its name, or **Remove** it, with **Undo**
beside ([1109](../decisions/1109-ten-more-open-questions-answered.md)). A file of any other kind (a PDF, a spreadsheet) pasted
or dropped in the text is kept there too, and linked where you put it ([1111](../decisions/1111-ten-more-open-questions-answered-again.md)). Opened from its link on a device
it has not reached yet, it is said to be on its way. A video or sound put in so shows as a box with its name: press it to
play it there. A web page and an e-book made from the document play it too; a PDF and a Word file have its name. Write a PDF as
an image is written, `![The chart](chart.pdf)`, for a box that opens it ([1160](../decisions/1160-formats-and-files-closed-video-sheets-pages-and-versions.md)).
A picture added any other way (dropped onto a folder, imported, or in a Notion export, a Scrivener project or a Word
file) is kept the same way, known by what it is whatever its name: a PNG, JPEG, GIF, WebP or SVG, a phone's HEIC or
AVIF photo and a TIFF scan, without where it was taken, the camera or when. A camera's raw file, whose details cannot be
removed, is left out and said so; a BMP holds none, and is kept as it is
([decisions 0976](../decisions/0976-a-browser-opened-by-a-code-good-once-and-phone-photos-cleaned.md), [1147](../decisions/1147-ten-more-open-questions-tiff-components-and-looking.md)).
On another device the image's line arrives before its file does: there it shows as a frame of the picture's shape,
*On its way*, until the file has synced, then as the picture. So does one added by someone no longer there, and a file
linked, while other devices' work is still coming in ([1156](../decisions/1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md)); else it says *Image not
found*, and shows the moment the file is there ([0882](../decisions/0882-a-picture-not-here-yet-shown-on-its-way.md)).
An image dropped beside the text, in its margins, goes in at the line beside it, and one dropped below the text at its
end, a caret showing where as you drag; files dropped where nothing takes them are refused, never opened in place of
the app ([0447](../decisions/0447-images-dropped-beside-the-text.md)).
Select an image to drag its sides narrower or wider and, alone on its line, place it left, centred or
right from the bar above it; drag an image or selected text to the side of a paragraph to put them in
columns, and drag the gap between columns to share the line. The file keeps them as Pandoc and Quarto
write them (`{width=60% fig-align=right}`, `:::: columns`), typed that way too, and every export
follows them ([decision 0130](../decisions/0130-images-sized-and-placed-and-columns.md)). **Crop** on the bar
shows all of the picture with a box to drag by its edges and corners (Enter keeps it, Esc leaves it as it was, Reset
shows all of it); the picture file is kept whole and the crop written beside its width (`crop="10% 0% 25% 5%"`: top,
right, bottom, left), so it can be changed or taken away later, and every export shows it cropped (Word by its own
crop, so it can be uncropped there too) ([decision 0448](../decisions/0448-images-cropped-the-picture-kept-whole.md)).
**Rotate** turns it a quarter clockwise each time (`rotate=90`), its crop turning with it, the picture file again kept
as it is ([decision 0449](../decisions/0449-images-turned-a-quarter-at-a-time.md)).
Copy a selected image (⌘C, or ⌘X to cut it) to paste it elsewhere: another app gets its picture as you see it, cropped
and turned; another document of the same workspace gets the same file again, sized, cropped and described as it was;
a document of another workspace gets a copy of its picture, through the images dialog
([decision 0543](../decisions/0543-an-image-copied.md)). **Copy image** in its right-click menu does the same, and text copied with
images in it takes them along ([1112](../decisions/1112-ten-more-open-questions-headings-books-and-merging.md)). The formatting bar's
**Colour** gives selected text one of nine colours, or a background in one, and **Alignment** sets the selected
paragraphs left, centred, right or justified; ⌥⇧⌘C and ⌥⇧⌘A open their menus ([1159](../decisions/1159-twenty-more-open-questions-books-fonts-and-an-index.md)). The file keeps them as named classes on Pandoc's spans and divs
(`[words]{.red}`, `[words]{.yellow-background}`, `::: text-center`), the theme decides how each colour looks, light
and dark (a theme's **Text colours**), and every export follows them in Kuraa's light colours
([decision 0439](../decisions/0439-text-colour-and-alignment-by-named-classes.md)); `| a | b |` then Enter
makes a table (Tab between cells, right-click for rows and columns, and to make a column wider or narrower, as dragging its edge with the mouse does ([1115](../decisions/1115-ten-more-open-questions-books-fields-and-gestures.md)): its dashes in
the file, which Pandoc makes the columns' relative widths, [0858](../decisions/0858-a-testers-fourth-round-sync-words-tables-and-pastes.md); **Insert table** in the menu);
`$$` then Enter starts display math, and `$x$` puts math in the line: each is typeset as you write (click a formula,
or move into it, to change its TeX, drawn beneath as you type; one in a line too, Enter keeping it and Escape leaving it as it was, [1117](../decisions/1117-ten-more-open-questions-choosing-searching-and-moving.md)), and may use what the document defines with
`\newcommand` in its math or its header's `header-includes`
([decision 0495](../decisions/0495-math-typeset-in-the-editor.md)). ⌘F finds and replaces, ⌥⌘O shows the outline, and F8 goes to
the next conflict; clicking a file's conflict count opens it at the first
([decision 0040](../decisions/0040-writing-in-the-editor.md)). In a conflict, each version can be typed in; what they started from can't, and the cursor goes on
to after the conflict ([decision 1160](../decisions/1160-what-is-typed-in-a-conflicts-original-is-kept-after-it.md)). An empty document says how to start,
and ⌘/ (Ctrl+/), the menu, or the desktop app's Help menu lists everything that can be typed and
pressed, from the same tables the editor binds its keys from
([decision 0044](../decisions/0044-polish.md)).

**Your shortcuts.** On that list, **Change shortcuts** (or **Change shortcuts…** in Go to file's `>` and the desktop
app's menu) lets you change the keys of almost everything: the app's own (Settings, navigation, the panes, and commands
that have none at first, such as **Close this pane**), every component's commands, and the editor's formatting keys
(Bold, the headings, lists). Click a shortcut and press the keys you want; Backspace leaves it with none, Esc keeps it
as it was. Keys something else has are offered to you to take from it. Keys kept for editing (copy, paste, undo), for
the browser or for a workspace's key are refused, saying why. ↺ puts one back, **Put every shortcut back** all of them.
Your shortcuts are a setting of yours, so they follow you to your other devices; shortcuts changed on two of them while apart are both kept ([1134](../decisions/1134-ten-more-open-questions-lists-chapters-and-openings.md)). Safari keeps ⌘, for its own Settings
before the page sees it, so in Safari Kuraa's Settings are ⌥⌘, (the desktop app has ⌘, as well)
([decision 0526](../decisions/0526-your-shortcuts.md)).

## Components

The sidebar, the file tree in it, Preview, Search, the Outline and **Running code** (the code session
in the document's ⋯ menu, and **Packages…**) are **components**, each a feature
on by default that you can turn off for yourself (Settings › Components, in the *You* tab). The core draws no
navigation, only what is done to files; with no layout on, there is a menu at the upper left (the
workspaces, **New file**, **Files…** and **Settings…**:
[decisions 0087](../decisions/0087-navigation-is-made-of-components.md),
[0089](../decisions/0089-preview-search-and-outline-are-components.md),
[0092](../decisions/0092-running-code-is-a-component.md)). A component's keys are said once and bound
by the core, which refuses keys something else has ([0091](../decisions/0091-the-feature-runtime-commands-and-places.md)).

### Where each is on: you, the workspace or the device

Each feature is switched at one level, by where it is relevant and to whom
([0592](../decisions/0592-components-say-where-they-are-relevant.md)):

- **You.** Most are ways of seeing and working that nobody else notices (Composition mode, Corkboard and outline,
  Search, Preview, Running code, the theme editor…): on or off for you in every workspace, in Settings › Components'
  *You* tab, the same on all your devices. A feature's page can set it otherwise for one workspace or on this device
  ([0657](../decisions/0657-a-persons-feature-set-otherwise-on-its-page.md)). **System search** off takes your documents
  out of the system's search (Spotlight, on a Mac or an iPhone); on again, they are given again.
- **The workspace.** A few are about how it is organised or what its documents hold for everyone (Document details,
  Shapes, Document sets, Sections, Links, Annotations with Comments and Coding, Kuraa Khaani, Templates, Publish, the Editor):
  on or off for everyone in it, switched by whoever may change its settings, in the *Workspace* tab. With Comments
  or Coding off, a document that has comments or codings says how many under its title, with the way to their page
  in Settings. To read without comments yourself, the document's ⋯ menu has **Hide comments**, for every document in
  this browser: each then says how many it has, with **Show** ([0680](../decisions/0680-comments-not-there-unseen.md)).
- **The device.** A few are about the computer or phone you are on: the menu bar, pop-up menus and taps felt on a
  phone: on or off for it alone, in the *Device* tab. An iPhone draws the menus itself at first; a computer's app does once
  *System pop-up menus* is on. Notifications is yours, on every computer and phone; whether this one interrupts you is in
  **Settings › Notifications**. A feature the device cannot run (the
  menu bar in a browser, say) is not listed there ([0548](../decisions/0548-a-device-lists-what-it-can-run.md)).

### Settings by topic: Editor, Notifications, Connections and Running code

Settings' list has three groups: **You, Document, Workspace, Host**, the core's own; what components bring; and
**Acknowledgments**, at the foot. In the second, some components' settings are listed by what they are about, whichever
component brings them, before **Components**, where all of them are turned on and off
([1009](../decisions/1009-components-settings-by-topic.md)):

- **Editor**: smart punctuation, the formatting bar, how each kind of document opens (as formatted text or as source), and Composition
  mode;
- **Notifications**: which kinds of notification you want, a switch each, under the name of the component each
  comes from (Kuraa's own first); a component's own are on its page too. A kind turned off is none at all: not in the list, not said by the system, on
  every computer and phone of yours. What needs you (a question only you can answer, work of yours at risk) has no
  switch. First among them, **Notifications on this device**, for this computer or phone alone: off, it does not
  interrupt you (the system says nothing), and the list is still there. Where you have refused Kuraa's notifications,
  **Open the system's settings…** goes to where they are turned on;
- **Connections**: your library's sources (Zotero, a CSL JSON file), your sites and your tablets, a line each saying
  whose is connected, with **Connect…** or **Change…** for its key or address, and what Kuraa may change there. Your
  servers are in *You*; the sites linked to a workspace and your personal backup of it are in *Workspace*
  ([1086](../decisions/1086-connections-a-line-each.md));
- **Running code**: whether code in documents runs on this computer, where, for whom and within what limits, the
  packages of the open workspace, and the settings of Pandoc, R and Podman. Listed only where code can run: a phone has none.

A component that is off has a line there, with **Turn on**. Its page in Components says which topic its settings are in.
Every other component's settings are on its page. Read aloud's voices are opened from its player too (**Choose
voices…**), and the page of shapes from a document's kind, under its title.

### The list in Settings › Components

Settings › Components has a tab for each level a feature is switched at, **You**, **Workspace** and **Device**
([0614](../decisions/0614-components-in-tabs-by-level.md)), each feature in the one where its switch is; it opens at
You, and a tab with something that needs attention says how many; whose each tab's switches are is behind the (?)
at the head of the list ([0657](../decisions/0657-a-persons-feature-set-otherwise-on-its-page.md)). Under each tab, each
group is a card of its own, its name and how many as its heading, folded and unfolded from there
([0610](../decisions/0610-components-list-in-cards-and-groups.md)). All start open but those this device cannot use, and
each stays as you leave it, in this browser ([1007](../decisions/1007-a-components-settings-on-its-page.md)):

- **You**: grouped by what each does for you (Writing, Organising, Research, Code and rendering, Reading aloud,
  Bringing in and sending out, Tablets and copies); then **Document formats**, and
  the blocks no feature brings; the app's own (Sidebar, File tree, the theme editor) last
  ([0585](../decisions/0585-components-listed-by-what-they-are.md), step 4);
- **Workspace**: the open workspace's (Writing, Organising, Research, Bringing in and sending out, The app itself), and
  first any it has on that this host lacks;
- **Device**: the device's (Code and rendering, The system), then the downloads no component gives and, for whoever
  runs the host, **Your components**: those not part of Kuraa, added from a git repository (its branch followed, a
  newer commit offered as an update, or kept at the **Version** you choose, one of its tags, [1155](../decisions/1155-twenty-more-open-questions-web-pages-versions-and-first-words.md)), a zip file or a folder, each saying where it came from; an update or a removal
  in use when Kuraa starts again ([0925](../decisions/0925-your-components-from-a-git-repository-or-a-zip.md)). An update of
  one from a repository is told of in your notifications too ([1143](../decisions/1143-ten-more-open-questions-templates-arrows-and-updates.md)).
  On a computer with no page open, `kuraa components` does the same ([Running a host](Running-a-host.md)).

What only serves another component is listed with it, set in beneath it: Zotero and CSL JSON file under Reference
libraries, Kokoro and Cloud voices under Read aloud, Notion and Obsidian import under Import, Comments and Coding under
Annotations, reMarkable under Tablets; each keeps its own switch. A feature's blocks are said in its row (Mermaid:
*Draws \`\`\`mermaid blocks*), and only blocks no feature brings are listed under Blocks
([0585](../decisions/0585-components-listed-by-what-they-are.md)).

### What needs attention

Beside **Components** in Settings' list, and at the head of it, is how many are on for you and how many need attention
([0585](../decisions/0585-components-listed-by-what-they-are.md), step 3): what keeps from working here (a feature
waiting for one it needs, written for another version of Kuraa, refused, or whose code has nowhere to run), said in its
row. Pressed, *need attention* lists only those, in place of the tabs, each with its switch; *Show all* brings the
tabs back.

### A component's page

A component's name in Settings › Components opens its **page**, with everything about it: what it is, the feature it
is part of and its parts, what keeps it from working, its settings for the workspace and for you, your keys for it,
what it gives to running code, its downloads, and last, below all that is its own, where it is on (the workspace, you,
this device: each level with its switch, or who decides it where you may not change it)
([0585](../decisions/0585-components-listed-by-what-they-are.md), steps 2 and 3). Every setting that is a component's is on
its page, its keys too, unless a topic has them (above): its page then has one line that goes there. Settings' You, Workspace and Host are the core's alone
([1007](../decisions/1007-a-components-settings-on-its-page.md)).

### A feature or format of yours, set otherwise in some places

A feature of yours has one switch in the list: your default, the same in every workspace and on all your devices. Its
page has it too, and under it, **Except**: *On this device*, and *In* each workspace on this device, each **Default**,
**On** or **Off** ([0657](../decisions/0657-a-persons-feature-set-otherwise-on-its-page.md)). Set for a workspace, it
follows you to your other devices; set on this device, it stays here. This device's choice comes first, then the
workspace's, then your default. Where any is set, the switch in the list shows as mixed; switching it there sets the
feature the same everywhere again, the exceptions given up. How documents open is set the
same way for each kind of document, in Settings › Editor, **For** choosing the place ([0662](../decisions/0662-formatting-as-you-type-set-otherwise-on-its-page.md),
[1019](../decisions/1019-documents-open-as-formatted-text-or-source.md)).

A component's own settings for you can be set otherwise too, where the component allows it (the text editor's smart
punctuation and the formatting bar's fading, for two): over its settings, **For** chooses *Everywhere* (your
default), *On this device*, or *In* a workspace, those set differently marked, and the settings below are then that
place's ([0669](../decisions/0669-your-component-settings-set-otherwise.md)). Only what you change there differs from
everywhere else: change your default later and the rest still follows it. This device's settings come first, then the
open workspace's, then your default. **Use your default here** gives a place's up.

### Your keys for a component

Keys of yours that a feature uses are entered on the feature's page, under *Your keys*: Header art's Unsplash
access key (**Your access key ›**; the picker's Unsplash tab sends you there), for one. Each is checked as it is
entered and kept on your computer with your other keys and pairings, never in a workspace. It is on all your computers
unless you untick **Use on all my computers** beside it (a pairing only once you allow it,
[0440](../decisions/0440-credentials-on-all-your-computers-by-default.md)), sealed with a settings key only your
computers have (each gets it sealed to a key of its own, the one your identity named for it as it vouched for it,
[0708](../decisions/0708-four-holes-in-the-identity-closed.md); it stays the same when you remove a device or recover your identity,
[1058](../decisions/1058-what-only-fraud-asked-for-taken-out.md)). Each computer signs what it shares, and takes
only what one of yours signed, so a server keeping a copy of your settings can neither put back an old one nor take one
away ([0661](../decisions/0661-what-a-seat-writes-said-by-your-computers.md)): update all your computers together, as
one from before this shares nothing the others take. A feature reaches only the sites its component names (0417, the
credentials step).

### When two offer the same thing

Where two features offer to do the same thing (the workspace's search, citing, compiling a folder, its navigation),
**Which one is used** at the top of Settings › Components' *Workspace* tab chooses the one that does, for everyone in the
workspace; **Which one is used here** at the top of its *Device* tab chooses its navigation and pop-up menus for that device alone. Kuraa's own does it
until something else is chosen, and where only one feature offers, there is nothing to choose and nothing is shown
(0417 §7).

### Components built on components

A component may offer **extension points** of its own for others to build on, and its page in Settings › Components
says what it needs, what it adds to and what adds to it; components use each other's code only
through a `/contract` entry ([0146](../decisions/0146-components-own-extension-points.md)). How to write one is
[Making components](Making-components.md).

## Arranging folders and compiling a book

Any folder can be **arranged by hand**: drag a file or folder between two rows of the file tree (a line
shows where it lands), or move it with **Alt+↑** and **Alt+↓**. The order is kept in a plain
`.kuraa-order` file in the folder (one name per line), which moves with it. Anything new in an arranged
folder (made, dropped, imported or moved there) goes at its top and stays there until you move it; whatever
the order does not name is shown first, by name ([0306](../decisions/0306-whats-new-in-an-arranged-folder-goes-at-the-top.md)).
**Sort by name** on the folder's menu forgets the order. **Export…** on any folder's
menu (or the top level's: ▾ at the view's name, after **Import…**) makes one book of its folders and documents, in that order (Word, PDF, HTML or EPUB, rendered as documents are,
where code runs): folders' names and documents' titles become headings, one level deeper for each folder
down ([0529](../decisions/0529-compile-is-export.md)). It opens as a dialog over the page, closed once the book is made ([0816](../decisions/0816-export-is-a-dialog.md)): the book's settings at the left, and at the right the folder's contents in that order, each at its heading's level: untick a document or folder to leave it out (it shows faded in the file tree), or untick a folder's **Heading** when it only organises. Untick a folder's **Titles** for scenes that run on under its heading, with what you put **Between documents without titles** (`#`, or `* * *` for a line) between them. Tick a document's **Front matter** (a dedication, an epigraph) to put it after the title page and before the contents, on a page of its own, without its title ([1115](../decisions/1115-ten-more-open-questions-books-fields-and-gestures.md)). Under **Only with status**, tick the statuses to keep to (*Final draft*, say): documents with another, or none, are left out ([1134](../decisions/1134-ten-more-open-questions-lists-chapters-and-openings.md)). The book has a subtitle and author for its title page, a table of contents, lists of its numbered figures and tables, **Numbering** (*Chapter 1: …*, or every heading 1, 1.1, …; chapters' numbers in words, *Chapter One*, or on a line of their own above the title; with either, **Figures numbered by chapter**, *Figure 2.3*, tables and equations too), **Top folders as parts** (*Part I*, *Part II*, each on a page of its own, the chapters numbered on through them, [1116](../decisions/1116-ten-more-open-questions-pictures-boards-and-chapters.md)), a Word template for a Word book and a cover for an EPUB (files in the workspace). These choices and the book's title are kept in
a `.kuraa-compile.yml` in each folder ([0093](../decisions/0093-order-and-compile-over-folders.md), [0106](../decisions/0106-a-books-own-settings-and-epub.md)).
A Word book can carry its documents' comments: choose **Comments**, *Everyone's* or *Only yours* (asked each time, not kept), and those
on them are Word's own, each on its words in its own document; one whose words are not in the book (its document left
out, or its words changed) is left out, and the export says how many ([0999](../decisions/0999-a-books-comments-in-word.md)). A document's
Export has the same choice, **Comments in Word** ([1118](../decisions/1118-ten-more-open-questions-colours-columns-and-marks.md)).

## Importing

**Import…** on a folder's menu (or the top level's: ▾ at the view's name) brings in files from your
computer, chosen or dropped on it: a Word document (or OpenDocument, RTF, EPUB, HTML) or a Scrivener
project (2 or 3, its folder or a .zip of it) is made a folder of documents, converted by the built-in
pandoc, unless you choose **Add it as it is**; any other file (a PDF, a picture, a recording), or several
files at once, is added to the folder as it is, as a drop on the file list adds it ([0571](../decisions/0571-import-adds-any-file-and-create-in-plus.md)). A Word document gets a document for each chapter (or
section), its comments as comments on the words they were on, with their replies and those resolved, its tracked changes accepted
([0199](../decisions/0199-word-comments-imported.md); an OpenDocument text's comments too, [1116](../decisions/1116-ten-more-open-questions-pictures-boards-and-chapters.md)), its tables as tables where a document can hold them, and a table
that lays out a page (a CV's, a form's: cells joined, lists in cells) as the paragraphs and lists in it
([0683](../decisions/0683-word-files-in-fixed-colours-and-drawn-as-typed.md)), and back out: the Comments panel's **Export to Word with
comments** saves a document as Word with its comments and their replies as Word's own threads, those resolved marked so, each on its words
([0216](../decisions/0216-comments-exported-to-word.md)), and a book's Export its documents' ([0999](../decisions/0999-a-books-comments-in-word.md)); a Scrivener project its binder's folders and documents in order (a document with others in it, a folder with that text of its own, where **Documents in documents** is on), with each one's synopsis,
label, status, keywords and your own fields, its word target, what goes in its book and its title, author, target and deadline for its book, its
research files, its notes and project notes in a Notes folder, its comments as comments (on the
words they were on; those written in the line, on the word before them) and its footnotes, linked or in the line, as footnotes ([0116](../decisions/0116-importing.md), [1134](../decisions/1134-ten-more-open-questions-lists-chapters-and-openings.md)).
A Notion export (as HTML, or Markdown & CSV; its .zip or its folder) gets its pages as documents, a page with
pages in it as a folder with its own text, each database as a document set whose columns are its
properties (their kinds guessed from a Markdown & CSV export's values), the links between its pages kept (a relation's too, [1160](../decisions/1160-formats-and-files-closed-video-sheets-pages-and-versions.md)), a page's emoji its document's icon, and its cover its header art ([0194](../decisions/0194-importing-from-notion.md), [0200](../decisions/0200-notion-markdown-and-csv.md)).
Where its dates are written like 05/01/2024 and nothing in the export says whether the day or the month comes first,
Import asks ([0957](../decisions/0957-notion-dates-day-or-month-first.md)).
An Obsidian vault (or any folder of Markdown notes; its folder or a .zip of it) comes as it is, each
note keeping its properties, its `[[links]]` made links that follow the note (one to a block, to the heading it is under), a note embedded on a line of its own included there ([1158](../decisions/1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md)), its embedded images
among its own files, and its callouts, highlights and comments in pandoc's Markdown
([0197](../decisions/0197-importing-from-obsidian.md)). Other components may bring kinds of their own to Import (`@kuraa-writer/import/contract`).

## Composition mode

**Composition mode** (⌥⌘P, or the document's ⋯ menu) shows the page alone, full screen, until Escape:
with typewriter scrolling, the document's words and target at the foot of the page, and the other
paragraphs faded, as you choose in Settings › Components › Composition mode
([0120](../decisions/0120-composition-mode.md)). ⌥⌘P in a folder's **Text** shows that alone, without the count
([1131](../decisions/1131-ten-more-open-questions-built-or-closed.md)). It works in
**Source** too, and for an earlier version shown from History ([1156](../decisions/1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md)).

## Read Aloud

**Read Aloud** (⌥⌘R, or the document's ⋯ menu) reads the document from the cursor, the sentence being said
shaded and each word marked as it is said; again pauses. You can write while it reads: a click puts the cursor, and
the voice goes on where it was. **⌥-click** (Alt-click) on a word moves the reading there, the cursor staying where it
is; once you have put the cursor away from the reading, the player offers **Read from the cursor** (⌥⇧⌘R), and a selection
**Read from here** (on a phone, hold a word). Writing away from the reading stops the page following it; **Back to the
reading** brings it back ([0692](../decisions/0692-the-cursor-and-the-reading-apart.md)). The player at the foot of the
page steps a sentence back or forward and sets the speed and the voice. The desktop app
reads with the Mac's own voices (the premium and enhanced ones you have installed in System Settings ›
Accessibility › Spoken Content), the iPhone app with the iPhone's (Settings › Accessibility › Spoken Content, iOS 17
or later), a browser with its own. On a Mac and an iPhone the app keeps reading when it is not in front: in a hidden
window, in the background, with the screen locked; the lock screen, Control Center and the media keys pause it, go on,
and go a passage on or back. On an iPhone a call pauses it, and so does taking out your headphones
([0695](../decisions/0695-reading-on-in-the-background.md)). **Kokoro**'s natural voices read on a computer and, in English, on an iPhone
([0812](../decisions/0812-kokoro-on-an-iphone.md)), nothing sent away: the player offers them while it reads (a download of 123 MB, kept once per device and listed
on Kokoro's page in Settings › Components), and once they are here they come first for English; on a computer, Read aloud's
settings offer Kokoro's 16-bit model as well, fuller to the ear and 163 MB more, fetched as you choose it
([0881](../decisions/0881-kokoros-model-a-choice-for-the-device.md)); in French, Spanish,
Italian, Brazilian Portuguese or Hindi it offers Kokoro's voices for those (24 MB more, pronounced by espeak-ng,
fetched on its own). **ElevenLabs**' and **Speechify**'s voices read with your own key, added on Cloud voices' page in
Settings › Components, on a computer and an iPhone alike, and read on there in the background too
([0811](../decisions/0811-cloud-voices-on-an-iphone.md)); what is read is sent to the service, so the player asks
first, for each workspace, saying what the service says it does with it. Kokoro and Cloud voices are your features,
switched for you in Settings › Components: read aloud gathers their voices
([0427](../decisions/0427-run-kits-kinds-become-brokers-points.md)). The player lists only some of them: those in your
languages (your browser's, those you chose a voice for, and the document's), and of each provider's voices of a
language only the enhanced and premium ones, where it has any. **Voices in the list**, on Read aloud's page in
Settings › Components, turns either rule off and ticks or unticks each voice, for you or for this device alone; a voice
not listed is never chosen for you, and **More voices…** at the foot of the player's list shows them all
([0721](../decisions/0721-the-voices-in-the-list.md)). A voice your account with its service cannot use now says so
in the list (on a free ElevenLabs plan, the voices you added from its Voice Library *need a paid plan*) and is never
chosen for you; and where a voice cannot read, the player stays open and says why, above its voices, so you can choose another there
([0785](../decisions/0785-a-voice-its-account-cannot-use.md)). The player is one row, a phone's width: back, play,
forward, the speed, the voice's button and stop; the voice's list, and the voices to download (a dot on the button
while one is offered), open above it from that button, and open of themselves where a voice cannot read
([0810](../decisions/0810-the-player-a-phone-holds.md)).
A PDF is read from a passage you select in it (**Read
Aloud** in its right-click menu; a click on a word there moves the reading), less its running heads, page numbers, footnotes, captions, equations, references and
numeric citations ([0254](../decisions/0254-read-aloud-and-voices.md)). An EPUB is read the same way, from a
passage you select, chapter after chapter, its pages turned as the reading goes on, a click on a word moving it; its
notes and the numbers calling them, page numbers, tables and figure captions are left out, as are the chapters a book
keeps apart from its reading order ([0693](../decisions/0693-books-and-office-documents-read-aloud.md)). So is a Word
or OpenDocument text document, as it stands while you edit it: select a passage and choose **Read Aloud**; its words
are marked over its pages as they are said. As in the editor, a click puts your cursor only, so you can write while it
reads, and ⌥-click on a word moves the reading there. Spreadsheets and presentations are not read aloud.

## Word counts and targets

The open document's **words** are at the foot of its ⋯ menu, below when it was saved: `Word count: 1,234 (Total today: +312)`, the total your net words today in every document; clicking it
opens a panel to set a target for the document (kept in its header as
`target-words`) and one for a day (yours, on this device), and to see everyone's words today and
yours for the last seven days. Words by day come from the workspace's history: every save but merges
counts on the day it was made, for everyone it names, on whichever device; [templates](#templates) are not counted. A folder's Export shows each document's words, the
book's total, and a target for the book ([0094](../decisions/0094-word-counts-and-document-details.md)), with a day to reach it by, which
says how many words a day are left to write ([1159](../decisions/1159-twenty-more-open-questions-books-fonts-and-an-index.md)).

## The inspector

The **inspector** (**Inspector** in the ⋯ menu, or ⌥⇧⌘I) is a column beside the document that stays open as
documents are opened, and after a reload, until it is closed. Its sections come from components: a
**synopsis**, **label**, **status** and **keywords** (tags, each in its colour), kept in the document's header
(`synopsis`, `label`, `status`, `keywords`), a label's colour by the document in the file tree; Label and Status called
what you like and a label's or keyword's colour chosen in Settings › Components › Document details ([1118](../decisions/1118-ten-more-open-questions-colours-columns-and-marks.md)); a
keyword dragged onto a document in the file list, or onto one or several chosen on a corkboard beside, given to them too ([1131](../decisions/1131-ten-more-open-questions-built-or-closed.md)); the label, status and keywords of
several documents chosen in the file list set at once, by **Details of 3 documents…** on their menu ([1159](../decisions/1159-twenty-more-open-questions-books-fonts-and-an-index.md)); the
workspace's own **fields** (a checkbox, text, number, date, choice or tags, set in Settings › Components ›
Document details, a default shown faint until set); a set's columns, for a document in a set; its **words**
and target; **notes**, a document of their own kept with it (`chapter.md.files/notes.md`), edited there by
everyone at once; **bookmarks** to documents (by their id: they never break; drag one there from the file list), to a heading in one (type `#` and the heading after its title, [1118](../decisions/1118-ten-more-open-questions-colours-columns-and-marks.md)) and web pages, the document's in
its header and the workspace's in `.kuraa-bookmarks.yml`; when it was made and last changed; and the
workspace's notes (`.kuraa-notes.md`) ([0210](../decisions/0210-the-inspector.md)).

## Documents in documents

A document can have **documents in it**, and a folder a text of its own: both are a folder with its text in it, as
`index.md`, shown in the file tree as one row by its text's title, opening its text, the documents in it beneath; a folder's Export
heads the folder by that title, its text first. **New document inside** (a document's menu in the file tree) and
dropping a document onto another's row put documents in it; **New document after…** puts one just below it ([1115](../decisions/1115-ten-more-open-questions-books-fields-and-gestures.md)); **Add text to this folder** gives a folder its text. **Split
at cursor** (⌥⇧⌘K, or **Split here** in the text's right-click menu) puts what follows the cursor in a new document after this one, titled by a selection or the heading
it begins with, its footnotes, label, status and keywords with it, copies of the pictures it uses, and the comments on it ([1159](../decisions/1159-twenty-more-open-questions-books-fonts-and-an-index.md)); **Merge with next** (a document's menu in the
file tree, or **Join** at the seam between two documents in the Text view) adds the next one's text at the end and
deletes it (a folder after it, its own text and then every document in it, [1155](../decisions/1155-twenty-more-open-questions-web-pages-versions-and-first-words.md)), and one Undo there gives both back ([1109](../decisions/1109-ten-more-open-questions-answered.md)); several documents chosen in the file
tree are merged into the first of them by **Merge 3 documents** on their menu ([1112](../decisions/1112-ten-more-open-questions-headings-books-and-merging.md)) ([0147](../decisions/0147-documents-in-documents.md), [0192](../decisions/0192-one-page-tabs-and-beside.md)).
A document in another document shows, at its top left, the way back: the folders above it by name and the documents
it is in by title, `Drafts › The Book › Part One`; clicking a document opens it, clicking a folder shows it, as a
document in a set does ([0574](../decisions/0574-the-way-back-from-a-document-in-a-document.md)). A picture, a PDF or a book kept there has it too ([1106](../decisions/1106-small-open-items-the-easy-ones.md)). In a peek it is not
shown ([1006](../decisions/1006-the-iphones-reports-of-21-december.md)).

## Templates

**Templates** are documents to start new ones from. Right-click a folder for **Use as templates folder**: its documents,
and those in folders inside it, are templates (a pages icon marks it; it is kept in the folder's `.kuraa-templates.yml`).
**New from template…** on a folder's menu, or ＋'s, lists them: choose one and give the new document a title, and it is
made with the template's text, its pictures, and its label, status and keywords. **Save as template** on a document's menu copies it
into the templates folder, making a `Templates` folder where there is none. **Template for new documents…** on a folder's menu
chooses one for the folder: a new document made there (＋ with the folder shown) begins with its text, the title left for you
to type, and nothing is saved until you type ([0211](../decisions/0211-templates.md)). The folders inside it begin new
documents with it too, until one of them chooses another, or **A blank document**, for itself ([1111](../decisions/1111-ten-more-open-questions-answered-again.md)).
It is of the template's kind: from an R Markdown template, an R Markdown document ([1143](../decisions/1143-ten-more-open-questions-templates-arrows-and-updates.md)).

A template fills in three words, once, as a document is made from it: `{{date}}` (the day, as 2026-12-30), `{{name}}` (your
name) and `{{folder}}` (the folder the document goes in, or the workspace at the top level). Type them in its text, its
title or a field of its header: a template titled `Journal {{date}}` gives each new document that title, to keep or change. The template keeps
the words, and so does code in it. Templates are not counted in the words written each day, and a templates folder is left
out when the folder it is in is exported; one exported itself makes a book of its templates.

Templates work with **shapes**, which say what a kind of document must hold. Where a folder has no template chosen and a
shape applies to it, a new document there begins with what the shape requires: its headings, its fields. The shapes
written in your workspace that you choose for a document by name are listed in **New from template…** and **Template for
new documents…** after the templates. A template is checked against its shape as any document is, so you see where it no
longer fits, but it is not counted as one of that kind elsewhere: a concept map saved as a template is not on the project's
dashboard, nor offered when you link to a concept map ([0591](../decisions/0591-templates-and-shapes-joined.md)). Where a shape has
changed since, its page lists the templates behind it, and **Update it** puts in the headings each lacks ([1156](../decisions/1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md)).

## A folder as one text

Beside a folder's **Corkboard** and **Outline** is its **Text**: all the documents in it, all through it, one after
another as one text, each written in where it stands (its own file, its own room); ↓ at the end of one goes on into the
next, ↑ from a title back into the one before, and ↗ opens one on its own ([0148](../decisions/0148-a-folder-as-one-text.md)).
The word count, the **⋯** menu, the formatting bar ([1156](../decisions/1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md)) and the panels are about the one the cursor is in ([1155](../decisions/1155-twenty-more-open-questions-web-pages-versions-and-first-words.md)).
⌘F finds and replaces in all of them, **Replace all** asking first
([1115](../decisions/1115-ten-more-open-questions-books-fields-and-gestures.md)).
Choose files in the file tree (Shift-click or Shift+↑/↓ for a range, ⇧⌘-click, Shift+Ctrl-click elsewhere, for one more
or one less) and two or more show together as one text, a folder chosen with all in it ([0150](../decisions/0150-files-chosen-together.md)), or as cards or rows by **Corkboard** and **Outline** above it ([1117](../decisions/1117-ten-more-open-questions-choosing-searching-and-moving.md)). **Open together**,
above what a search finds and on a saved search's list, shows the documents found so too ([1116](../decisions/1116-ten-more-open-questions-pictures-boards-and-chapters.md)).
One of them dragged takes them all ([1118](../decisions/1118-ten-more-open-questions-colours-columns-and-marks.md)).
The menu of a row chosen with others acts on all of them: **Move N items to…**
([0542](../decisions/0542-several-moved-together.md)) and **Delete N items**, as the Delete key does; asked first where a
folder is among them or they are more than ten, and undone together
([0989](../decisions/0989-several-deleted-together.md)); one that cannot be put back is said by name, the others put
back, and Undo tries it again.

## Panes and tabs

The main area is **one page**: a click (in the file tree, on a card, a search's result, a link) opens a document in its
place, shown from its top, with the cursor at the end of its text, where writing goes on
([decisions 0641](../decisions/0641-a-document-opens-at-the-start-of-its-text.md),
[0905](../decisions/0905-the-cursor-at-the-end-and-folders-shut-after-a-drag.md)); a new document has it at the start of its
empty text; **‹** at its top left
(⌃⌘←, Alt+← elsewhere, or a mouse's back button) goes back, where you were in it. **⌘-click** (Ctrl-click) opens it in a **tab** of its own, the tabs drawn while there are several, in the
window's row while there is one pane and along each pane's top with several
([0514](../decisions/0514-the-windows-row.md), [0564](../decisions/0564-the-row-only-with-tabs.md)); **⌥-click** (Alt-click),
or **Open beside** on a document's menu, opens it in the **pane beside**, or a new one at the right. **Open in a new
window**, on that menu, opens it alone in a window of its own (not on a phone;
[1016](../decisions/1016-the-ways-of-opening-one-list.md)). **⌘'** (Ctrl+') splits
the pane you are in to the right, **⇧⌘'** below it (with one pane, ⌘' brings back the pane you last closed); so do **Split
right** and **Split down** on a tab's menu, and, by name in Go to file, **Split the window right** and **down**, a pane
along all of that side. With several panes, pointing at one shows its **×** and a **grip** (⠿) beside it: drag the grip to
move the pane to a side of another, to an edge of the window, or onto another to swap the two; click it for its menu
(split it, move it to a side of the window, close it). Panes are split and moved only where each keeps room to be used
([0489](../decisions/0489-panes-of-any-shape.md)). In the desktop app ⌘W (Ctrl+W) closes the tab you are in, as **File › Close this tab** does, and the
window only once no tab is left; ⇧⌘W closes the window meanwhile. In another of its windows (Updates) ⌘W closes that window.
In the app (not in a browser, which keeps these keys for its own tabs), **⌃Tab** and **⌃⇧Tab** go to the next and the
previous tab of the pane you are in, **⌃1** to **⌃8** (Alt+1 to 8 on Windows and Linux) to that tab, **⌃9** (Alt+9) to its
last, and **⌃`** and **⌃⇧`** to the next and the previous pane; ⌘1 to ⌘9 stay your workspaces'
([0993](../decisions/0993-keys-for-the-tabs-and-the-panes.md)). **⌥⌘** and an arrow (Ctrl+Alt elsewhere) goes to the pane on that side,
and with ⇧ moves the pane you are in that way; **⌃⇧Page Up** and **⌃⇧Page Down** move the tab along its row, and past the
row's end into the pane there ([1117](../decisions/1117-ten-more-open-questions-choosing-searching-and-moving.md)). Drag tabs, or documents from the file tree, into a pane, to any side of one for a new pane
there, or to an edge of the window for a pane along all of it; drag the dividers between them. The pane you are in is the open document's: its ⋯ menu (how it is seen, its
panels under Show, what to do with it), the panels, the word count and composition mode follow it. Your panes, tabs and
where you were in each are kept in this browser, for each workspace ([0178](../decisions/0178-panes-and-tabs.md),
[0192](../decisions/0192-one-page-tabs-and-beside.md)). Where the window is too narrow for two, the panes' tabs are in
one; widened again, the panes come back as they were. In **Go to file** (⌘P), `>` (or ⇧⌘P) lists every command by
name, with its keys, and `#` the headings of the open document, to go to one ([1112](../decisions/1112-ten-more-open-questions-headings-books-and-merging.md)).

Drag the edge of the sidebar, of the inspector or of a side peek to make it wider or narrower; a double click gives it its
first width again. Each is kept on this device.

A **peek** opens a document over the page without leaving it: **Open in a side peek** (a sheet at the page's right) or
**Open in a centre peek** (a card in its middle, the page dimmed), on a document's menu in the file tree; or **Peek** on
the bubble of a link to a document, which shows it the way your last peek was shown, at the side at first
([0596](../decisions/0596-a-links-one-peek.md)). A card of the corkboard, a row of the outline and a result of Search have
them on their right-click menus too ([1115](../decisions/1115-ten-more-open-questions-books-fields-and-gestures.md)), and with one of these chosen, or a document in the file tree, **Space** peeks at it ([1158](../decisions/1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md)). What is in the peek is the open document, to write in as any other; links clicked in it
open in it, ‹ going back. The buttons at its top right show it the other way, open it in a pane beside or as a page (in
place of the one under it, ‹ back to that), and close it (×). Esc, a click on the page or in the sidebar also close it. A peek is not kept when
the app is reloaded ([0490](../decisions/0490-peeks-over-the-page.md)). On a phone there is one peek, a sheet from the foot of the
screen: draw its top down to close it ([1016](../decisions/1016-the-ways-of-opening-one-list.md)).

## Corkboard and outline

Click a folder's name for its **Corkboard** or its **Outline** (whichever was shown last), shown
where a document is; its icon opens and closes it, as does a double click on its row ([0858](../decisions/0858-a-testers-fourth-round-sync-words-tables-and-pastes.md)) (the folders above it head the view: click one, or the workspace, to show it). Both show what is in the folder, in the file
tree's order, as index cards (each document's title, synopsis, label, status, keywords and words) or as rows
(the synopsis a second line under each). Write a synopsis on a card, or a synopsis, label, status, keywords or target in a row,
and it goes into the document's header, open or not; drag a card or a row to arrange the folder, or
press **Alt+↑** or **Alt+↓** with its title focused (the file tree follows). Choose several as in the file tree (⇧⌘-click, Shift+Ctrl-click elsewhere, for one more or one less, Shift-click for a range, Escape for none) to arrange, move or delete them together ([1117](../decisions/1117-ten-more-open-questions-choosing-searching-and-moving.md)). A folder's card names the first few things
in it, in the tree's order, and how many more there are ([0908](../decisions/0908-a-folders-card-names-what-is-in-it.md)); it opens that folder; a click on a document's card, anywhere but its synopsis, opens the document
([0096](../decisions/0096-corkboard-and-outline.md), [1022](../decisions/1022-a-testers-reports-of-23-december.md)). Files or folders dropped on it from the computer are added to the
folder, as a drop on its row in the file tree adds them; and the line beside its name counts its documents, their words
and its other files (PDFs, pictures) ([0853](../decisions/0853-a-testers-fourth-round-the-page-top-and-files-brought-in.md)).

In the outline, **Columns** chooses what each row shows (the workspace's own fields too), and a heading pressed sorts by
it, up, then down, then back to the folder's own order ([1118](../decisions/1118-ten-more-open-questions-colours-columns-and-marks.md)).
Drag the edge between two headings to widen a column; double-click it to have them as they were ([1131](../decisions/1131-ten-more-open-questions-built-or-closed.md)).

## The graph

**Show graph** (⌥⌘G, Ctrl+Alt+G), or **Graph** among a folder's views, draws the workspace (or the folder, or the files
chosen; a Kuraa Khaani project from the **Graph** button on its dashboard) as a graph, as Obsidian does: each document a dot, sized by how much it links with, and a line for each link
from one to another, in its text or its header (a field naming a document, as Kuraa Khaani's `from:` does, or a file's
path). The pointer on a dot lights it and what it links with; drag a dot, drag the background to move,
scroll or pinch (or + and −) to zoom, ⛶ or 0 to see everything; names show as you zoom in. Click a dot to open it (⌘ in
a tab, ⌥ beside), or right-click it. The cog at the top right opens **Graph settings**: **Filters** (a search, `path:`
for a path, `[field:value]` for a document's header, as `[khaani-type:observation]`; **Codes** to add each document's codes, **Attachments**, **Existing files only**, **Orphans**), **Groups**
(a query and a colour: what it finds drawn in that colour; `[khaani-type:field-memo]` colours a project's field memos;
under yours, those components give, each with a switch: with Kuraa Khaani on, *Kuraa Khaani's kinds* draws each of its
six kinds in its line's colour, after your own groups, [0572](../decisions/0572-the-graph.md) §1d),
**Display** (arrows, when names fade in, the size of dots
and lines) and **Forces** (how it is laid out). They are yours, for each workspace.

With Coding on, **Code graph** (or **Show code graph**) draws the codes used there, each in its codebook colour, and
the documents coded with them: a thicker line for more codings. **Code tree** links each code to the one it is under;
**Unused codes** shows those used nowhere; with **Documents** off, codes are linked where they are **used together**,
in one passage or in one document. Click a code to see everything coded with it.

The inspector's **Local graph** (or **Show local graph**) draws the open document and what is linked with it, as
Obsidian's local graph does: **Links**, what it links to and what links to it, or, with Coding on, **Codes**, its codes
and the other documents coded with them. **Depth** says how many links away it reaches; **Incoming links** and
**Outgoing links** which links it follows; **Neighbour links** draws the links between those too. Click a dot to open
it, and the local graph follows; the button at its top right shows the whole graph
([0572](../decisions/0572-the-graph.md)).

## Sections

A **section** gathers folders under a heading in the file tree: right-click a folder for **Make a section**, or choose
**Create section…** on ＋'s menu (or a folder's) for a new one, by name. Its name is drawn as a heading in small
capitals, and what is in it is listed under it at the heading's own indent rather than one step further in; click the
heading to fold it away and again to unfold it (⌘-click shows the folder, as a folder's name does). It is still a
folder: drag folders and documents into it, rename it, delete it. **No longer a section** on its menu makes it an
ordinary folder again, nothing in it moved. A section is kept as a `.kuraa-section.yml` in its folder, so everyone in the
workspace sees the same sections; whether one is folded is yours ([0685](../decisions/0685-sections.md)).

## Document sets

A **document set** is a folder whose documents are seen as one: right-click a folder for **Make a
document set**, or choose **Create document set…** on ＋'s menu for a new one, by name ([0571](../decisions/0571-import-adds-any-file-and-create-in-plus.md)). An ordinary folder's menu offers each kind (a document set, a templates folder, a Khaani project, a section) together, after **Delete…**, and a folder that is one already offers only its way back to an ordinary folder ([0608](../decisions/0608-a-folder-of-a-kind-offered-its-way-back.md)); one inside a templates folder offers none. Clicked, it shows as a **List**: a row
for each of its documents, with its title, its text below (an image by its description, and the images it has said
first, as *2 images*; a - where there is nothing), and the set's columns, each a field of the
documents' headers (a checkbox, text, a number, a date, a choice, tags), with a default for a document
without it. The folders in it are above the rows, each opened by a press ([1118](../decisions/1118-ten-more-open-questions-colours-columns-and-marks.md)). A new set has no columns: choose them (a to-do list, say, is a set with a checkbox column
whose default is unchecked). A default is shown faint and never written; a value is written into the document's
header only when someone sets it in the list (× clears it, back to the default). **Columns** lists them:
drag one by its grip (or press Alt+↑ or Alt+↓ on it) to arrange them, turn its switch off to hide it from the list
(its settings kept: still under the title, where ↓ from the title goes to them and ↑ back ([1154](../decisions/1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md)), filtered and sorted by), click one for its settings (its name, kind,
default, and **Take away**, which leaves every document's field as it is), and **＋ Add a column** to add one (the fields
the documents have that the set does not show are offered; [0437](../decisions/0437-a-sets-columns-as-a-short-list.md)), **Filter** shows only the documents
every condition holds for, **Sort** sorts them by the title or a column (or by the folder's order, as arranged), those
alike by it by another with **Then by…** (in progress first, then the newest;
[1122](../decisions/1122-a-sets-second-sort-and-its-one-row-from-the-first.md)), and a
column's heading sorts by it too, and dragged, arranges the columns; a row you change in a sorted list stays where it is while you work there, so the
next click lands where you aim ([0540](../decisions/0540-a-changed-row-stays-put.md)), and glides to its place once the
mouse leaves the list (from the keyboard, once you leave it; on a touch screen, two seconds after your last change;
[0650](../decisions/0650-changed-rows-settle-once-you-are-done.md)). Click a document's title to open it; **Open in**,
beside Sort, says where: as a **Page** (in place of the set), in a **Side peek** or a **Centre peek** over it
([0490](../decisions/0490-peeks-over-the-page.md)), or in a **New tab** or a **New pane** beside the set
([0541](../decisions/0541-a-set-opens-in-a-tab-or-pane.md)), or in a **New window**; ⌘-click and ⌥-click still open a tab or a pane beside.
In a narrow window it offers only what differs there: no New pane or New window where one pane is seen at a time, and one
**Peek** at a phone's width ([0679](../decisions/0679-a-phones-frictions.md)). **＋ New document…**,
at the top of the list, adds a document by its title (click it and type,
[0787](../decisions/0787-a-sets-new-document-field-reads-as-an-action.md)); it shows just under it, newest first, until the list is
sorted, filtered or arranged again ([0681](../decisions/0681-a-sets-new-document-box-at-the-top.md)). Return adds it, and
Return again, nothing typed, opens it (as a click on it would; ⌘ and ⌥ too). A picture pasted
into **New document…** makes a document with the picture in it, called what you typed (or *Picture*). To
change a title, click the ✎ that shows at its right as you point at it
([0493](../decisions/0493-a-sets-title-opens-its-document.md)); drag a title to move its document. Pictures, PDFs and
other files Kuraa shows are listed too, by their titles or names
([1108](../decisions/1108-ten-open-questions-answered.md)), with the values their fields give, which are changed in their
**Document settings** ([1115](../decisions/1115-ten-more-open-questions-books-fields-and-gestures.md)). Filter and Columns drop down from their
buttons, and Sort is a menu; each closes with Escape, a click elsewhere, or its button again
([0535](../decisions/0535-a-sets-toolbar-drops-down.md)). Where its columns don't fit the width there is (a phone, a
narrow pane), the list is no table to scroll across: each document is its title, the first checkbox column before it, and
its values after it as they read (a choice or tags as themselves, a checkbox's name where it is checked, the others
named, *Due 12 Dec*; empty ones left out); press the values for a sheet of all its fields, to change any
([0546](../decisions/0546-a-set-that-does-not-fit-is-a-list.md)).

Once a set has a choice among its columns, **View** in its toolbar shows it as a **board**: a column for each of the
choice's values, a card in it for each document. Drag a card to another column (or press Alt+Shift+← or →) to give the
document that value, or up and down to arrange it; **＋** at a column's head adds a document with that value, and **✎** on a card
shows its fields ([1116](../decisions/1116-ten-more-open-questions-pictures-boards-and-chapters.md)).

Once it has a date, **View** shows it as a **calendar** by that date too: a month, each day with its documents. Drag a
document to another day (or press Alt+Shift+← or → for a day, ↑ or ↓ for a week) to give it that date; **＋** on a day adds
a document with it, and those with no date are listed below ([1117](../decisions/1117-ten-more-open-questions-choosing-searching-and-moving.md)).

The set is kept in the folder's
`.kuraa-set.yml`, plain YAML for everyone in the workspace
([0142](../decisions/0142-document-sets.md)). Changed by two people while apart, each keeps what they changed; of one
setting both changed, such as the sort, the later is kept ([1087](../decisions/1087-a-sets-file-merged-by-its-settings.md)).

## Kuraa Khaani

**Kuraa Khaani** is a research method's six kinds of writing, kept linked: *observations* (from fieldwork; Markdown or
R Markdown), *field memos* (an observation's second draft, telling a story), *reading responses* (notes taken while
reading), *literature memos* (writing that discusses a reading response), *concept maps* (the explanation of a code, in
three sections: **Observations**, **Arguments** and **Next steps**) and *theory memos* (writing that grows from one of a
concept map's arguments). It is the workspace's, as it organises its documents: turned on in Settings › Components,
in the *Workspace* tab, by whoever may change the workspace's settings, it is there for everyone in it. Then right-click a folder for **Make a Khaani project**, or choose **Create
Kuraa Khaani…** on ＋'s menu for a new one, by name ([0571](../decisions/0571-import-adds-any-file-and-create-in-plus.md)).

A document is of a kind when its header says so (`khaani-type: field-memo`; Khaani's own fields are named `khaani-…`,
[0597](../decisions/0597-khaani-type.md)), and says what it was written from (`from:`, a
link to each document by its id), so a renamed or moved document keeps its links. Clicked, a project shows as its
**Khaani** dashboard, and only as that (no corkboard, outline or text; **Graph**, by its name, shows the project as a
graph, [0572](../decisions/0572-the-graph.md)): first **New observation**, a field whose title and
Enter make an observation and open it, dated in its header (`khaani-date`) by your computer's day; under it **New
reading response**, whose words find items in your reference libraries as you type: Enter alone makes a reading
response of that title, while an item chosen from the list (↓ and Enter, or a click) makes one reading it (`source:`, the
item's address) and, where your library lets Kuraa add notes, a new note on the item linked to it, kept in step both
ways. A project may be tied to one library, a Zotero group shared by everyone in the project, say, in Settings ›
Components › Kuraa Khaani (*Each project's library*; [0600](../decisions/0600-a-khaani-projects-zotero-group.md)),
whose name beside *New reading response* opens it there: kept in the project's file, so it is the same for everyone,
items are then found and linked from that library alone (none, and why, where your key does not reach it or it is
switched off in Settings › Connections, under *Library*); **Every library of yours** unties it. A `source:` you type
yourself that is not in that library is said beneath the response's title ([1152](../decisions/1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md)).
Under them, the project in figures, a word over each number (its words, those written today and this week, days
written in a row, and with Coding on its codes; click its words for those written each day,
[1149](../decisions/1149-ten-more-open-questions-bibliographies-and-back.md)), then its three lines of work side by side, each its latest few with
what is written from them under each: **Field**, a running list of observations under the days they were observed
(*Today*, *Yesterday*, *Tuesday*, *Last Friday*, *March 3rd*), each with its field memos; **Reading**, the latest reading
responses, each with its literature memos; **Concepts**, the latest concept maps, each with its theory memos. Documents
of no kind yet, and the project's own steps (kinds copied from an import's field, observations dated from one), are
folded at the foot under **To tidy**, there only when there is something
([0606](../decisions/0606-khaani-dashboard-pared-back.md)).

A document of no kind yet has the kinds to choose from under its title too, where it is open ([1147](../decisions/1147-ten-more-open-questions-tiff-components-and-looking.md)).

The star beside a document's title, in a list or under the title of the one open, makes it a favorite, first in each list it is in (observations by day have theirs
under **Favorites**, above the days). Favorites are the project's, the same for everyone in the workspace, kept in its
folder's `.kuraa-khaani-favorites`: the document itself is not changed
([1033](../decisions/1033-a-khaanis-favorites.md)).

A line's name opens its own page. **Field**: New observation, the line's next steps, then **Observations by day**, a
calendar of the observations, each on the day it was observed (its `khaani-date`, at its time of day where it says one):
a **Month** (a day's first three, and *N more…*) or a **Week** (each day's in full, with where it was observed); ‹ and ›
go a month or a week back or on, **Today** back to now, a day's number shows its week, and **＋** on a day (on a touch
screen, in the week) makes an observation of that day by its title. Under a day's observations, fainter, are the field memos written from them
([0604](../decisions/0604-observations-by-day-and-a-field-memo-copied.md), [1108](../decisions/1108-ten-open-questions-answered.md), [1134](../decisions/1134-ten-more-open-questions-lists-chapters-and-openings.md)); under it **By day**, every observation as
the dashboard lists them, with where it was observed and **＋ field memo** where none is written from it. **Reading**:
New reading response, the line's next steps, every reading response with what it reads and its literature memos (＋
literature memo where none). **Concepts**: the line's next steps, the project's codes beside every concept map, with
its code, what its sections hold, its categories, each with how many locations it has ([1147](../decisions/1147-ten-more-open-questions-tiff-components-and-looking.md)), and each of its arguments with the theory memos taking it up (＋ theory memo where
none). Each page's next steps are five, a nudge rather than a list of everything (an observation with no field memo, a
reading response with no literature memo or no `source:`, a concept map's argument with no theory memo, its sections
left empty, a plan under its Next steps not yet ticked; and what a document lacks of its kind's shape: a field memo
with no observation in its `from:`, an item under a map's Observations that does not start with a link to an
observation or a memo (nor follows one: the nearest paragraph before its list that starts with a link, or a category heading
that is one, counts for every item of the list, [0612](../decisions/0612-a-link-said-once-for-a-list.md)), a link to a document of another kind), each with a button that does it. Above both kinds of a
line, each kind's name opens a table of every one of them, and ＋ makes one by a title. A step
that writes something makes the new document, linked, in the kind's folder (*Field memos*, …) and opens it; ＋ at a
kind asks which observation a new field memo is written from. Under an observation's
title, its **Field memos** are named, each opened at a click, and **＋ Field memo** makes a new one as a copy of it, its
second draft: the observation's text under a field memo's own header (*…, retold*, `from:` linking back to it), opened to
be rewritten. Its words are in the project's total, but not counted as written (today, this week, days in a row, and Word counts'
words today): only what you then change or add is, as its commit says it is a copy. A new document begins
with what its kind requires: a concept map with its three headings.

**Manage codes** (beside *Codes* on the Concepts page, or the number of codes on the dashboard) opens the project's
**Codes** page, as qualitative software keeps its code system: every code under the project's, arranged as in the
codebook (▾ folds the codes under one; folded, it says its uses with theirs), or **Most used**, or **By name**, with a
search; **Show** narrows it to codes with no concept map, used once, not used, or whose map is to be put right. Each
code says how often it is used (pressed: Retrieve), its synonyms (*= …*), and its concept map: the one that explains it
(opened at a click), **Write one** where there is none, or a warning where it has several or one named otherwise (**Name
it as the code**, **Name the code as it**). A code and its map go together: double-click a code's name (or **Rename…**
in its ⋯ menu) and its map is renamed with it, its filename following where it followed the title; rename the map, or
the code in Coding's Codes, and a Khaani page that sees it renames the other.

Arranging codes changes nothing but where they sit, so it is done at once and said in a bar at the table's foot with
**Undo** (⌘Z undoes the page's changes one after another): drag a code onto another to put it under it, to the top or
foot edge of a row to put it beside that code (a line shows the level), or onto the column heads for the project's top;
while you drag, the bar says what the drop will do. The ⋯ menu has **Put under…**, **Put under the code above**, **Move
out a level** and **New code under it…**, and the keyboard works as in an outline: ↑↓ move, ←→ fold, Space or ⌘-click
chooses a code, ⇧ a range, ⌘] puts it under the code above, ⌘[ moves it out a level, Enter renames. Codes chosen
together are dragged together, put under one, merged into one, or **grouped under a new code** (a bundle: the new code
made where they were, they under it; it can have its own concept map, as a code at any level can). **Delete…** deletes a
code at once where it codes nothing and explains nothing (Undo brings it back), and asks first otherwise.

**Merge into…** (or a code dragged with ⌥, or dropped on a row's **Merge…** while dragging) is always asked first: the
question counts the passages and documents that will be coded as the other code, names the codes that move and each
concept map folded in, and offers **Put under … instead**, which keeps the code as one of its own. Merged, a code
becomes a **synonym** of the other: its passages, everyone's, count as the other's, the codes under it go under it, its
name finds the other when typed after # or written as a #tag, and its concept map is folded into the other's (each
section's content added to the same section, its loose locations under a category of its name, links to it pointed at
the other; then deleted, which Undo in the file list brings back), or, where the other has none, becomes its map.
Nothing coded is rewritten, so a merge can be undone: press the synonym (*= Women*) on the kept code's row and
**Separate “Women” again**, and it is a code of its own again, where it was, its passages its own; the codes that moved
stay where they went, and a folded concept map stays folded
([0843](../decisions/0843-codes-arranged-safely-merges-asked-and-undone.md)). **Split…** makes new codes, under it (it becomes
their category) or beside it, and lists its passages: each one of yours is sent to one of them with a click, or left
where it is (others' are shown, theirs to recode; one in a document open here is left, to be closed or recoded there).
Concept maps naming none of the project's codes are at the foot, with **Make its code**
([0609](../decisions/0609-a-khaani-projects-codes-managed.md)).

Khaani keeps each kind in a folder of its own inside the project (*Observations*, *Field memos*, *Reading responses*,
*Literature memos*, *Concept maps*, *Theory memos*): a document given a kind, or another, anywhere else in the project
moves into its kind's folder a moment later, with its links, its tab and its own files following it, as moving it in the
file list would; so do those already out of place when a folder is made a project (a Notion import, say). Folders you
make inside a kind's folder (*Observations/Site A*) are yours and kept. However many it moves at once, that is one step in
History ([1149](../decisions/1149-ten-more-open-questions-bibliographies-and-back.md)). Rename a kind's folder in the file list and
Khaani keeps that kind's documents under the new name. Documents of no kind stay where they are
([0599](../decisions/0599-khaani-keeps-each-kind-in-its-folder.md)).

Open, a document of a kind says so under its title, quietly (*Field memo*), then, on the same line past a thin divider,
shows what its kind asks of it, an empty one a dash, a click on its name going to its box (the
**Shapes** component, [0586](../decisions/0586-shapes.md), [0594](../decisions/0594-a-documents-kind-under-its-title.md)):
a field memo's **Observation**, a click opening it, × removing it, and **Choose an Observation…** listing the
workspace's observations to link another; an observation's **Date** (a day, and a time of day if you want one) and
**Location** (a place, or the context it was made in), neither needed, kept in its header as `khaani-date:` and
`khaani-location:` ([0598](../decisions/0598-an-observations-date-and-location.md)). An observation with no date shows
its Date empty; where another field of its header says when (a Notion import's `created-time: 2025-12-13`), **From
created-time: 2025-12-13** beside it takes that date (**From another field…** where several do;
[0602](../decisions/0602-an-observations-date-from-another-field.md)). Click the kind to make it another (a concept map, say: its header's `khaani-type:`
changes). Where something is missing or out of place, a small dot follows the kind, and the same menu lists it under the
kinds, each with what puts it right (*Arguments is missing — Add Arguments*, adding the heading where it belongs). In the text, a missing section shows as a faint line where it belongs, with the same **Add**; a concept map
keeps its three headings (deleting one is refused, and says why; their words are yours to change), and pressing Enter
in its Observations list offers the observations and memos to link the new item to.

Each of a concept map's three sections is a list of items (locations, claims, steps), and may be sorted into
**categories** of your own: a heading inside the section, its items under it
([0607](../decisions/0607-items-and-categories-in-place.md)). In the section you are writing in, its foot offers
**＋ Claim** (or **＋ Location**, **＋ Step**) and **＋ Category**, and each category its own **＋ Claim**; a section
with nothing in it yet shows them too. Enter at the end of a section's or a category's heading begins its first item.
Point at an item or a category for its handle (⋮⋮) at its side: drag it to move the item (to another map too, open in the pane beside, [1155](../decisions/1155-twenty-more-open-questions-web-pages-versions-and-first-words.md)), or the category with its items, or click it for a menu —
move an item to another category, out of its own, up or down, or delete it; move a category up or down, remove it
keeping what it holds, or delete it with everything in it. With the cursor in an item, ⌃⌘↑ and ⌃⌘↓ (Alt+Shift+↑ and ↓
away from a Mac) move it, past the end of its category into the next ([1137](../decisions/1137-ten-more-open-questions-windows-items-and-scrivener-folders.md)). It is all still Markdown: a category is a `###` heading, its
items a list, Next steps' items tasks (`- [ ]`). Any shape can ask for the same (a section part whose content names a
list of items and a part with `heading: {}`, each with a `label:`), and gets the same controls.

What each kind holds can be changed for a project. **Settings › Components › Shapes › Show the shapes…** lists every
shape the workspace's documents may have: those its components bring and those written in it, each with which documents
it applies to, how many, how firmly it is kept, and anything wrong in it. **Change for this workspace** on one of
Khaani's (a concept map, say) writes a shape of the workspace's that extends it and opens it to be edited as text
(YAML, kept with the workspace in `.kuraa/shapes/` and synced with it): a section added to its `body` and `parts`, a field
added, or one given as `null` taken away; whatever it does not say stays Khaani's. It then takes the place of Khaani's
in the documents it applies to (a concept map is still a concept map, for a link wanting one). Khaani follows it too: its new concept maps begin with the workspace's sections, and its next steps ask only for those. **New shape** begins one
of the workspace's own, applied to the documents whose header says `shape:` its id, or those in a folder. A shape written
with a component's own id is refused and said so, not preferred.

A shape may also have its documents remember which version of it they were written to: given `record-version: true`,
each new document of it says `shape-version: 2` (its version then) in its header. Nothing needs the field, and Khaani's
own kinds leave it out. Where a document says an older version than the shape's now, the menu of its kind says
so (*Written to version 1 of Concept map, which is at version 2 now*) beside what changed, and **Mark it as written to
version 2** brings the number up. A document that does not fit its shape, for whatever reason, is always saved as it is.

Each line and each kind has a page of its own: click a line's heading (*Field*), a kind's (*Observations*) or its *N
more…* (⌘-click opens it in a tab; Back returns). A **line's page** sets each observation beside the field memos written
from it (each reading response beside its literature memos; on *Concepts*, the project's codes, then each concept map's
arguments beside the theory memos taking them up), with **＋ field memo** where there is none. A **kind's page** says
what the method means by the kind and lists every document of it, latest first or by title, with what it was written
from, what was written from it, its words, and when it last changed. Both have their own next steps and filter by title. Documents in the project with no kind are listed last, to be given one
([0570](../decisions/0570-kuraa-khaani.md)). Where their kind is already said in another field (a Notion import's
*Type*, say), **Copy their kinds from a field…** there: choose the field, give each of its values a kind (Kuraa guesses
from the words), and **Copy into N documents** writes the kinds, leaving any document that has one alone. The project
remembers it, so documents brought in later that say their kind the same way are a next step, copied with one click.
Observations with no date whose header says one in another
field (an import's `created-time`) are a next step as well, dated from the field most of them have (a creation date
before an edit's); the *Observations* page says how many have no date, offers each field that could date them, and
**Date N observations** writes `khaani-date:` in each, leaving those that have one
([0602](../decisions/0602-an-observations-date-from-another-field.md)). Today's date goes only on an observation made
new.

With Coding on, a project keeps its codes under a code of its own in the workspace's codebook, made with the project and
named as its folder (one made before is offered on the dashboard: make it, or use a code already at the codebook's top).
Typing # in a document of the project offers only the project's codes, and a new code typed there is made among them.
The dashboard's **Concepts** line lists them, each with how many passages it codes (click for Retrieve) and its concept
map; a code with passages and no concept map is a next step, *Write a concept map*, which makes one that explains it.

Tags written in the text, as notes brought in from Notion or Obsidian often have them (a line of nothing but tags:
`#longing`, `#coping_strategy #Rahar Presence`), are recognised in any document while Coding is on, and nothing is
changed: each is marked where it is. Click one and the code box opens with its name (`_` read as a space; a code of that
name, whatever its case, first; codes of near names suggested too), and above it, where the code goes: **The document**,
as a whole, or **The paragraph above** the tag (⌥↑ and ⌥↓ switch; the one last used is offered next). Enter gives the
code there, made where there is none (among the project's codes in a Kuraa Khaani project), and takes the tag out of
the text; Undo puts it back ([0584](../decisions/0584-tags-in-the-text-made-codes.md)).

In a Kuraa Khaani project, a link to one of the project's concept maps is read the same way, as notes from Notion often
code a passage by linking the page that explains the code: a small **#** follows each such link, and the link stays a
link. Click the # and the code box opens with the code the map explains (its `code:`), or, where it names none, the
map's title. The places are **The document**, and **The paragraph above** for a line of nothing but links, or **The
paragraph** the link is in. Enter gives the code there and takes the link out of the text (with the space before it);
a concept map that named no code is made to name the one given. Undo puts the link back
([0589](../decisions/0589-links-to-concept-maps-made-codes.md)).

Codings that come into a workspace from another, by **Move to…** another workspace, bring their codes with them: each
code they use that this workspace's codebook lacks is added, with the codes it is under, from the codebook of the
workspace they came from, and the move's note says how many. Those codes are there for now: Codes shows them *from
Fieldwork*, say, with **Keep**, and as any code they can be merged into one of this codebook's or deleted. A code the
codebook does not hold for some other reason (Coding was off where they landed, or the codebook could not be changed)
is added by itself, the same way, once you open a document here on a computer that also has the workspace holding it,
where a coding of yours uses it ([1124](../decisions/1124-your-codes-found-elsewhere-brought.md)). A coding also carries its code's name and colour, so a code no computer of yours holds is shown by its name, and can be added from the coding itself ([1158](../decisions/1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md)). One that only
others' codings use is shown by its name, *Distrust (from Fieldwork)*, and clicking it
offers **Add to this codebook**, or adding every code from there used here; Codes lists them too, under *Used here, not
in this codebook*. One no codebook on the computer holds says *A code not in this codebook*, and **Name this code…**
gives it a name, or makes it one with a code you choose, so that every coding of it comes back at once
([0798](../decisions/0798-codes-that-come-with-a-move.md)).

## The sidebar and files

With one tab open, the page runs to the window's top: along it, ‹ and ›, the formatting bar and the document's **⋯**,
on one line ([0564](../decisions/0564-the-row-only-with-tabs.md)). Open a second tab and the window's **row** comes
back over the page ([0514](../decisions/0514-the-windows-row.md)): ‹ and ›, the tabs and **⋯**, the formatting bar
below it. The sidebar runs to the window's top, the workspace's name its top line; in the desktop app on a Mac the
window's three buttons are before the name, on its line, and the window is dragged by what at its top is not a button
([0565](../decisions/0565-the-workspace-at-the-top.md), [0568](../decisions/0568-one-line-one-menu-one-button.md)). The button that puts the sidebar away (as ⌘\ does, and dragging its edge
nearly to the window's: [1116](../decisions/1116-ten-more-open-questions-pictures-boards-and-chapters.md)) is at
the right of its foot; put away, the button that brings it back is at the window's lower left, and on a Mac the window's
buttons at the page's top left, before ‹ and › ([0728](../decisions/0728-the-sidebars-button-back-at-its-foot.md)). At the window's lower right, what waits for you, in a word
([1114](../decisions/1114-notifications-shown-a-mark-its-list-and-one-bar.md)): **Update ready** while an update waits,
which says it again, else **Save recovery key** while your recovery key is on this computer only, with **Save
it…** in the list, which opens it in Settings › You ([0947](../decisions/0949-a-recovery-key-not-saved-waits-for-you.md)), else what a component says
needs you; with **+2** after it where two more wait or are new, and **2 new** where nothing waits and two things
happened that you have not seen. Pressed, it opens the list: under **Needs you**, what waits, each with its own
buttons and **Dismiss** (dismissed, it leaves the mark and stays in the list while it is true; on a touch screen, swiping its row sideways dismisses it too); under **New**, what
happened since you last opened the list, under the name of the document each is about, which pressing it opens (of more than three about one document, the newest two, the rest under **3 more**); then
what you had seen before, and under **Earlier** what is more than a week old, for thirty days. Opening the list is
seeing it: what was new is no longer counted in the mark. One list for all your workspaces: what is of another says
its name, and pressing it goes there. In a window as narrow as a phone the list is a sheet from the window's foot.
With nothing in the mark, **Notifications** among the commands opens it, by a shortcut if you give it one. Someone
else's comment on a document of yours, and their reply to a comment of yours, are there as they reach this device,
each once, under its document; pressed, the document opens at the passage commented on, selected. While Kuraa is in front, something new is a note in the corner with **Open**; while
it is not, the system says it, the newest for a document. What is new about the document you have open in front of
you is not said at all, and counts as seen. A document something new is about has a dot beside its name in the file
list until then. In the app on a Mac or an iPhone, Kuraa's icon carries the number of things new, until you have seen them. (With the
Notifications component off there is no list, and the mark opens the first that waits.) What you dismiss on one of your computers
or phones is dismissed on your others at once, and what you have seen is no longer new there a little later; not in a
browser on a server, which keeps a list of its own. It is there only while something waits or is new;
where the sidebar is put away, and in a window as narrow as a phone, the button that brings the sidebar back carries a
dot meanwhile. What is urgent (something only you can answer, or work of yours at risk) is not there but in a bar over
the page, with its own buttons and **Dismiss**, one bar however many there are: the first, and **and 2 more**,
which opens the list. Beside
the mark, who else has the open
document open, by their monograms; in a window as narrow as a phone, that is before **⋯** instead, as one monogram and
how many more, which lists their names when pressed. Where several people are signed in on
the computer, whose window it is is at the page's top right, in the place of **⋯**: their monogram, opening the
document's menu as ⋯ does (Settings › You where no document is shown).

The sidebar's top line names the place shown, the open workspace or one of yours. The bar below it has the workspace's
light and the view's name (**Files**) at its left and, at its right, the magnifier (Search), then **＋**. In a workspace
whose search is built in (a parameter of the workspace's, [0878](../decisions/0878-workspace-parameters.md); Kuraa
Notes' workspaces have it so), Search's field is on its own line under the bar instead: type, and the documents holding
every word are in the files' place; clear it, and the files are back. In a workspace whose documents are named by their
files (another parameter; Kuraa Notes' too), each is called by its file's name, as the notes app calls a note, with no
title line in it; **＋** asks for the title first and names the file after it as typed, and Rename… renames the file the
same way ([0877](../decisions/0877-a-notes-workspace-shown-as-the-notes-app-shows-it.md)). The view's
name, with ▾ after it, is a menu: the workspace's other views, where it has some, then a new file of another kind, a new
folder and what the views add (as **＋** right-clicked) ([decision 0156](../decisions/0156-the-sidebars-header.md),
[0565](../decisions/0565-the-workspace-at-the-top.md), [0568](../decisions/0568-one-line-one-menu-one-button.md)).
The name opens the menu of places: the workspaces; apart below them yours, the **Library** and **Tablets** (and what other
components add), the same whichever workspace is open. The quiet gear at the top line's right, beside it, opens Settings
at You ([decision 0590](../decisions/0590-settings-beside-the-workspace-name.md); the menu has no
**Settings…** of its own, [0770](../decisions/0770-no-settings-in-the-workspace-menu.md)). At one of yours, the bar
above it says where what you do there goes, **Into** and the workspace, with its light: choose another there and it opens,
and you stay where you are: what you were reading from there (a notebook, a library's item or its PDF) comes along into
its tabs, beside its draft, and stays in the workspace you left too
([decision 0605](../decisions/0605-into-keeps-what-you-read.md)). Choosing a workspace in the header's menu shows its
files, with its own tabs as you left them. Which of yours you were at is kept
for you, not for each workspace, and so is where you were in it: what you typed, the collection or the folders open, how
far down. What you copy, link or cite from there names the workspace it goes into (*Copy into Thesis*)
([decision 0429](../decisions/0429-yours-beside-the-workspaces.md)). Below the header are
the files (⇧⌘E), with a quiet bar above them, their name (a menu of the workspace's views, where a component adds one) and
a magnifier at its right for Search (⇧⌘F); ‹ in the bar goes back from Search to the view it was opened over. Where
the window is a phone's width, the sidebar is a drawer beneath the page, which slides aside from over it
([1037](../decisions/1037-the-sidebar-beneath-the-page-on-a-phone.md)), opened from the button at the page's top left, level with ⋯, or
drawn out by a finger moved to the right on the page ([1024](../decisions/1024-the-drawer-swiped-out-from-anywhere-on-the-page.md)); from the window's left edge, where a short grip shows it is, also while
you type or over a wide table; it goes once something is opened from it, and
stays open when another workspace is chosen in it
([0190](../decisions/0190-the-sidebar-without-its-strip.md), [0294](../decisions/0294-the-page-at-a-phones-width.md),
[0994](../decisions/0994-the-drawers-button-at-the-pages-top.md)).
Below it, the workspace folder; right-click the space below the files for a new file or folder, or a folder for one inside it. Documents (Markdown and R Markdown) are listed by their **title**;
text and source files by filename, each with a small icon its type defines (a page, code, data,
settings, a bibliography, …: [decision 0023](../decisions/0023-file-icons.md)). A PDF opens in a tab like any file,
drawn by pdf.js, its text there to select and copy; it is shown, never changed
([decision 0198](../decisions/0198-pdfs-a-format-shown-as-it-is.md)). Its controls (its pages, its **Contents** where it has bookmarks, zoom out and in, fit to the
width, Find) are in a bar at the top of its pane, where a document's formatting bar is, between Back and Forward and its
⋯ menu, drawn as that bar is; an image's, a book's and an office document's are there too, the same way, and each has the
⋯ menu a document has, with what applies to a file: **Open in…**, the shortcuts, Delete
([decision 0764](../decisions/0764-a-shown-files-bar-where-the-formatting-bar-is.md)). Where comments are on, text selected in it is
**highlighted** or **commented** on from its right-click menu (after **Copy**; on a touch screen from the bar at
the file's foot), or commented on from the speech bubble with ＋ beside the page, kept in your own file beside it as a document's comments are,
and drawn over its pages in everyone's colours; a comment's mark opens its thread
([decision 0202](../decisions/0202-highlights-and-comments-on-pdfs.md)); the speech bubble at its foot opens the Comments panel,
which lists them, each opened at its passage. Where coding is on, it is coded as a document is: **Code** in the same menu
codes a passage, and **# Code the PDF** at its foot the PDF as a whole; each code drawn over its passage in its colour, a
click there offering what a coding's tag offers in a document ([decision 0511](../decisions/0511-coding-pdfs.md)). Each comment in that panel has its replies, and **Reply** ([1152](../decisions/1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md)), and **Newest first** orders the list by when each was made ([1155](../decisions/1155-twenty-more-open-questions-web-pages-versions-and-first-words.md)). A PDF opens where you left it in its tab, at its page and zoom
([decision 0214](../decisions/0214-reading-pdfs.md)). **Copy link to this page**, in its right-click menu, is pasted in a document as a link
that opens the PDF there ([1160](../decisions/1160-formats-and-files-closed-video-sheets-pages-and-versions.md)). **Quote**, in the right-click menu of a passage selected in it, puts the
words in the document you last wrote in, at its cursor, with their citation and page (`“…” [@smith2020, p. 12]`, a long
passage a block quote); the PDF's reference is the one its name says (`smith2020.pdf`), else the one chosen the first time,
kept in `.kuraa/sources.json` ([decision 0215](../decisions/0215-quoting-a-pdf.md)). A PDF opened from the **Library** is quoted
the same way, its reference known ([1117](../decisions/1117-ten-more-open-questions-choosing-searching-and-moving.md)), and shows what is marked on it in Zotero, its
highlights, underlines, ink and notes, a comment opened by its button ([1118](../decisions/1118-ten-more-open-questions-colours-columns-and-marks.md)): to read here, and change there. An image (PNG, JPEG, GIF, WebP, AVIF, SVG) opens
the same way, whole or at its own size and zoomed (− +, ⌘-scroll, a pinch), an SVG's code shown by **Source** on its **⋯** menu, to be edited ([1116](../decisions/1116-ten-more-open-questions-pictures-boards-and-chapters.md)); click a spot in a picture, or drag over a part of it, to comment on it (by keys, Enter puts a spot in the middle, the arrows move it, with ⇧ they make it an area, and Enter comments, [1156](../decisions/1156-twenty-more-open-questions-what-has-not-come-yet-and-one-bar-over-many.md)), in the Comments panel as a PDF's are (an SVG's comments are on its code), [1152](../decisions/1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md), and, where coding is on, the **#** beside a place chosen to code it ([1157](../decisions/1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md)); drop images from your computer onto a
folder to add them there (or choose them with the folder's **Add images…**), through the same dialog as for a
document's images; drag one from the file list onto a document's text with ⌥ held to show it there; and open a
document's own image from the bar above it (**Open**, or ⌘-click it) ([decision 0209](../decisions/0209-images-a-format-shown-as-they-are.md)). A saved web page (`.html`) opens as the page it was, nothing in it run or asked of the web, its links opening in your browser, its code by **Source** on its **⋯** menu ([1155](../decisions/1155-twenty-more-open-questions-web-pages-versions-and-first-words.md)). Drop any other file, or a folder, onto a folder (or choose it from **Import…**, [0571](../decisions/0571-import-adds-any-file-and-create-in-plus.md)) to keep it there as it is: a folder with everything in it, its empty folders too, and a folder with nothing in it as a folder ([decision 0297](../decisions/0297-any-file-dropped-on-the-file-list.md), [0301](../decisions/0301-folders-dropped-large-files-asked-other-kinds-opened.md)); a Word, Excel or PowerPoint file is kept with its text black on a white page wherever it is opened, where it named the computer's own colours, which a computer in dark mode shows as white text ([0683](../decisions/0683-word-files-in-fixed-colours-and-drawn-as-typed.md)), and so is one Kuraa exports. It is drawn as it prints, without the grey lines an editor draws around a table that has no borders, and in its own fonts: those this computer has, or those Google Fonts has openly, fetched once (a document waits a few seconds for them at most) ([0765](../decisions/0765-office-documents-drawn-as-printed-in-their-own-fonts.md)); the fetching is turned off on the page of **Office documents** in Settings › Components, those fetched before still used ([1109](../decisions/1109-ten-more-open-questions-answered.md)). An EPUB opens as a book, a page at a time (two side by side where there is room) or scrolled: turn its pages with ‹ › or the arrow keys, go to a heading from its **Contents**, find words in it (⌘F), make its type smaller or larger (**A− A+**), and choose its font and how wide its lines are ([1152](../decisions/1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md)) and its page's colour, sepia among them ([1154](../decisions/1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md)); it opens again where you left it. Nothing in a book runs, and nothing it names on the web is fetched; a book locked by DRM says so ([decision 0460](../decisions/0460-epubs-a-format-shown-as-it-is.md)). Its text is
highlighted, commented on, coded, quoted and read aloud as a PDF's is, from the right-click menu of a passage you select, each kept
by its chapter and its words ([decision 0693](../decisions/0693-books-and-office-documents-read-aloud.md)); an Office document's bar adds, names, moves and deletes
a spreadsheet's sheets, and moves a presentation's slides ([1160](../decisions/1160-formats-and-files-closed-video-sheets-pages-and-versions.md)); its right-click menu has Cut, Copy and Paste,
then Read Aloud ([decision 0794](../decisions/0794-a-shown-files-right-click-menu.md)). **＋**, ⌘N in the desktop app or ⌥⌘N (Ctrl+Alt+N) anywhere, makes an untitled Markdown document at
once and opens it with the cursor in its text ([decision 0303](../decisions/0303-a-new-document-starts-in-its-text.md)),
its title above it; when you leave it, its filename is made from the title you typed
(`Tidal notes: Café` → `tidal-notes-café.md`), in the title's own script (`Война и мир` → `война-и-мир.md`,
[decision 0946](../decisions/0946-file-names-in-the-titles-own-script.md)). Left with nothing written in it (no title, no text, or both typed and
taken away again), it leaves nothing behind ([decision 0682](../decisions/0682-a-new-document-left-empty-leaves-nothing.md)). **Rename…** changes a document's title and its filename, together or
apart ([decision 0022](../decisions/0022-titles-and-filenames.md)), and any file's kind: Markdown, R Markdown, a text
file ([decision 0056](../decisions/0056-new-files-at-once.md)). Drag a file or folder onto a folder to move it there, or onto the
workspace name to move it to the top level; each move is committed. A closed folder held over for a second opens, so
you can drop into a folder inside it; once the drag ends, it closes again unless you dropped into it
([decision 0905](../decisions/0905-the-cursor-at-the-end-and-folders-shut-after-a-drag.md)). In the desktop app on a Mac, drag a file or
folder out of the window, onto the desktop, into a Finder window or into another app (a mail you are writing), to
copy it there: it stays where it is in the workspace, and an open document is copied as it is now
([decision 0469](../decisions/0469-files-dragged-out-to-other-apps.md)). Where several are chosen, dragging one takes them
all ([1115](../decisions/1115-ten-more-open-questions-books-fields-and-gestures.md)). A picture in a document's text is dragged out in the
same way, as its whole file ([1150](../decisions/1150-ten-more-open-questions-pictures-codes-and-licences.md)). To open what is in front of you in another app (a
PDF in Preview, a document in another editor), choose **Open in…** from its ⋯ menu, or from its menu in the file list (a PDF's, an image's and a book's too): on a computer, a list of the apps
that open it, the usual one first, and **Other app…** for any other on the computer ([1131](../decisions/1131-ten-more-open-questions-built-or-closed.md)) (on Windows, the system's own *Open with*); on an iPhone or iPad, the system's Open
In… sheet. The other app gets the file as it is, with what you just typed in it
([decision 0527](../decisions/0527-open-in-another-app.md)); a Word, Excel or PowerPoint file open in Kuraa is saved and closed there first, as
both would save it ([1152](../decisions/1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md)). A file of a library's item has **Open in…** on the item's page, which opens a
copy to read: what is changed in it does not go back to the library. The other way, files or folders dropped on a
folder are added to it as they are, a folder with everything in it (where one of its name is there, you are asked whether to
merge the two, which replaces no files, or keep both, [decision 1111](../decisions/1111-ten-more-open-questions-answered-again.md)); or copy them in the Finder (File Explorer) and
paste them (⌘V, Ctrl+V) on a folder or file of the list, to add them to that folder, or anywhere outside the text, to
add them where **＋** would make a new document ([decision 0482](../decisions/0482-files-and-folders-pasted.md)); in the desktop app, **Paste** in a folder's menu does too ([1154](../decisions/1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md)). ⌘C on a file or
folder of the list and ⌘V on another make a copy there, with the files kept with it but not its comments or its history
([decision 1111](../decisions/1111-ten-more-open-questions-answered-again.md)). Right-click a file for
**Document settings…** (any file's: its fields and, shared, its permissions), **Rename…** and **Delete**, or a folder
for a new file or folder in it, **Icon…** (an emoji, found by its name in your language, or one of Kuraa's icons, for a folder without text of its own, [1131](../decisions/1131-ten-more-open-questions-built-or-closed.md); Kuraa's are found by what they mean too, in English, [1155](../decisions/1155-twenty-more-open-questions-web-pages-versions-and-first-words.md)), **Rename…** (everything in it goes with it) and, shared, **Permissions…**. On a computer whose Kuraa keeps the workspace itself (not a server reached in a browser), **Show in Finder** (**Show in File Explorer** on Windows) on a file's, a folder's or the list's own menu shows where it is on the computer, chosen in its folder ([decision 0768](../decisions/0768-show-in-finder.md)). A file renamed or moved there is taken in as a move, as **Rename…** and **Move to…** make one, where Kuraa can tell it is the same file (the same contents, or the same name and much the same text): a document's comments, codings and pictures go with it, and links to it follow ([decision 0800](../decisions/0800-a-move-made-in-the-file-browser.md)). Where it cannot tell (a document renamed and edited at once, or deleted), what was kept beside it stays where it was, its name greyed, its tip saying *Kept beside report.md, which is no longer here*. A file deleted there is deleted for everyone, as **Delete** does, one open in Kuraa at the time too. No edit goes with it: edits not yet saved bring the file back, and Kuraa says so; edits saved but not yet in its history are kept beside it, as *name.unsaved.md*, which opens in its place. Many deleted at once (more than ten, or half the workspace) are asked first, in case it was a mistake (another program clearing the folder, say): the bar over the page says how many and names the first, whichever workspace you are in, and they stay on everyone else's devices until you choose **Delete for everyone** or **Put them back**; if they come back by themselves, nothing has changed. Files deleted a few at a time count together over ten minutes, so a program clearing the folder slowly is asked about all the same; and a file iCloud Drive keeps in the cloud alone to make room on the disk (its placeholder in its place) is not taken for deleted ([decision 0832](../decisions/0832-no-step-taken-on-a-guess.md)). And while the workspace's folder is not there (its disk taken away), nothing is saved into it or taken from it as deleted: your edits are kept, the saving bar says why, and it goes on once the folder is back ([decision 0821](../decisions/0821-deletions-made-outside-asked.md)). Files another device deletes are put in the Trash on this computer (or, where there is none, kept by Kuraa for 30 days), in a folder named for the workspace, never removed outright; when many go at once, your notifications say who deleted them and where they are, with **Put them back for everyone**, which brings back those you may change as they were before, on every device ([decisions 0822](../decisions/0822-deletions-from-other-devices-put-away.md), [0824](../decisions/0824-put-back-for-everyone.md)). Edits Kuraa kept for a document renamed or deleted in another program while Kuraa was closed are written beside where it was, as *name.unsaved.md*, the next time it starts; a new document's become its file ([decision 0823](../decisions/0823-what-is-kept-found-again.md)). So are those for a document renamed or deleted in Kuraa before it was opened again: beside its new name, or where it was ([decision 0832](../decisions/0832-no-step-taken-on-a-guess.md)). Two files whose names differ only in capitals or in how an accented letter is written (*Chapter.md* and *chapter.md*), made on two devices, are both kept: the later beside the first, named as a conflict's copy is, since a Mac's or Windows' disk takes the two names for one. And a file kept out of history on this computer (one its git ignores), at a name another device's work brings, is put in the Trash first, never written over (the same decision). The list works from the keyboard as a tree: arrows move and open folders,
typing a name's first letters goes to it, Enter opens, F2 renames, Delete deletes, Shift+F10 shows the menu
([decision 0512](../decisions/0512-the-file-tree-on-reka-ui.md)). A file is deleted at once, everyone's
comments and codings on it with it, with **Undo** in the note that says so, which brings them all back
([decision 1120](../decisions/1120-others-comments-go-with-their-document.md)); where no text is typed, ⌘Z (Ctrl+Z) undoes the last delete, rename, move, new folder or order
changed, and ⇧⌘Z does it again ([decision 0397](../decisions/0397-undo-for-files.md)). Once a delete can no longer be
undone (the workspace opened again, a day, or twenty deletes later), what it took goes to the system's Trash, or, where
the device has none, is kept by Kuraa for thirty days: a file never committed is not lost with it
([decision 0814](../decisions/0814-narrower-losses-closed.md)).

## A document's header

A Markdown or R Markdown document's **header** (the YAML block at the top: title, authors, date,
bibliography, PDF and HTML settings, …) is not shown in the page, except its **title**, which is the page's top
heading and is typed there (↑ at the top of the text goes up to it, Enter comes back down; [decision 0055](../decisions/0055-title-in-the-page.md)).
**Document settings** shows the whole header as fields
to fill in, with Pandoc's standard fields (and R Markdown's `output` and `params`) offered by name,
or as YAML; the Source view shows it as text ([decision 0021](../decisions/0021-document-header.md)).
Where the workspace has a bibliography of its own, Document settings gives the options that have Pandoc use it when you render by hand, to copy ([1157](../decisions/1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md)).
With no document open, it offers those opened lately, to open one there ([1023](../decisions/1023-a-testers-reports-of-24-december.md)).
In a workspace shared with others, a **Permissions** tile below them says who can read it and who can change it, with
**Change…** where you may change them ([0646](../decisions/0646-a-documents-permissions-in-its-settings.md),
[0656](../decisions/0656-a-documents-permissions-in-the-body-of-its-settings.md),
[0691](../decisions/0691-a-documents-permissions-said-in-its-settings.md)).

## A file's fields

Any other file has **Document settings** too (its right-click menu, or ⌘, with it open): its **fields**, in the same
form as a header's (fields to fill in, or YAML), and its permissions as a document's are said
([decision 0766](../decisions/0766-fields-and-settings-for-every-file.md)). A Word, Excel, PowerPoint or OpenDocument
file keeps them in itself, as its custom properties, where Word and LibreOffice show them (File › Properties): one
value each, text, a number, or yes or no; its title, author, subject and keywords are those Word shows as the file's own ([1116](../decisions/1116-ten-more-open-questions-pictures-boards-and-chapters.md)). Any other file (a PDF, an image, a text file) keeps them beside it, in its own
files' folder, `report.pdf.files/fields.yml`, which moves, is copied and is deleted with it, and with a **title** there it
is shown by that in the file list, its tab and Go to file ([1112](../decisions/1112-ten-more-open-questions-headings-books-and-merging.md)). They are saved as Settings
closes, and ⌘Z (Ctrl+Z) undoes the change. Document sets, the corkboard, the outline and Search use them as they do a
document's ([1115](../decisions/1115-ten-more-open-questions-books-fields-and-gestures.md)).

## The document menu and Search

The open document's **⋯** (its top-right corner) is a menu of what to do with it
([0074](../decisions/0074-the-document-menu-is-a-menu.md)): **Source** (the markdown, which you
can edit there too, alongside others editing the rich view: [decision 0015](../decisions/0015-editable-source.md);
⌥⌘S, Ctrl+Alt+S, shows it or the text again; to open every document so, **Open documents as** in Settings › Editor)
and **History**, ticked when shown; **Export…** (below); **Find and replace…**, **Outline**, **Insert
table**; **Save version…**; its code session (**Run all**, **Restart**, **Packages…**); and
**Document settings…** and **Markdown and shortcuts**, each with its keys; below
them, when it was last saved and kept in the history. **Search** (⇧⌘F: every text file, and open documents as they are being
typed, and the text of PDFs, books and Office files, read in the background and kept on this device, a result opening the PDF or the book at the match, an Office file at its start:
[0213](../decisions/0213-search-finds-text-in-pdfs.md), [1112](../decisions/1112-ten-more-open-questions-headings-books-and-merging.md), [1115](../decisions/1115-ten-more-open-questions-books-fields-and-gestures.md); by words in any of their forms, the best files first, "quotes" for a phrase, narrowed by
properties: `words:>2000`, `tag:harbour`, `status:draft`, `due:<2026-12`, `modified:7d`, `by:ana`, `in:chapters`, `-label:red`,
[0203](../decisions/0203-search-by-properties.md), suggested as they are typed, and listed while nothing is
([0217](../decisions/0217-search-suggests-properties.md)), a set's property shown by its name and found by any of its
words, though its key is what is typed (*Importance to Mateo* for `importance-to-mateo:`,
[0538](../decisions/0538-search-shows-properties-by-name.md)), and by what other components add: an annotation's code
(`code:harbour`), how many comments (`comments:>2`) ([0218](../decisions/0218-search-properties-from-other-components.md)),
the files a document links to and those linking to it (`links-to:storm.md`, `linked-from:index.md`), the pictures and files it
shows (`shows:figures/map.png`) ([1154](../decisions/1154-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md)), and the keys it
cites (`cites:hall2017`) ([0990](../decisions/0990-search-by-links-and-citations.md));
a search saved under a name for everyone in the workspace, and shown as a list of what it finds with a column for each
condition ([0220](../decisions/0220-saved-searches.md)), whose values you change there as in a document set, or, by **Only for me**, saved for you alone ([1117](../decisions/1117-ten-more-open-questions-choosing-searching-and-moving.md)); a regular expression between slashes, `/sea(s|side)\b/`, beside
words and conditions, whatever its case (RE2's syntax: no look-arounds or back-references), and what is found kept up to
date as documents change ([0593](../decisions/0593-search-by-regular-expressions-kept-live.md)); **Match case** for the
exact text, or a pattern alone in its case; a result opens the file at the match, marked and in the middle of the page, [0042](../decisions/0042-search.md),
[0154](../decisions/0154-search-by-words.md), [0595](../decisions/0595-a-match-shown-marked-in-the-middle.md)) is opened by the magnifier above the files: its field, and what it finds
below it (Escape, or ×, clears the field; Escape again goes back to the files: [0156](../decisions/0156-the-sidebars-header.md), [0190](../decisions/0190-the-sidebar-without-its-strip.md));
CSV files are not searched. **⌘P** goes to a file by a few letters of its title, name or path
([0157](../decisions/0157-quick-open.md)); before anything is typed it lists the files you opened lately here first, so
⌘P then Enter goes back to the one before ([0955](../decisions/0955-recent-files-first-in-go-to-file.md)). There is no Sync button:
devices sync as they connect and the personal backup every few minutes
([0076](../decisions/0076-a-quieter-sidebar.md)).

## The settings window

Settings are in one window of sections, each saying first who it applies to and where it is kept
([decision 0064](../decisions/0064-four-kinds-of-settings.md), [0169](../decisions/0169-settings-say-whose-and-where.md)): **You** (your name, email and
colour, your key, and how each kind of document is edited for you; on this device), **Document**
(the open document's header; in its file), **Workspace** (its name, as its heading, with **Rename
workspace…**; for its owner and admins, **Health** first, a warning shown only while something is wrong ([0876](../decisions/0876-the-invite-and-move-pages-say-less.md)): a line for each thing wrong,
what the sync light warns of, changes to who is in it not settling, its records growing unusually fast or put in
their order twice, anything Kuraa could not bring up to its version there, and a workspace your own devices alone keep, with no one else, no server and no personal backup, which losing them would lose ([0862](../decisions/0862-an-owner-who-lost-everything-and-what-comes-back.md)), and, where it uses the new encrypted sync (sealed refs), a device's full copy of the history found missing a part, which is then not read, or, this device's own, not sent ([0868](../decisions/0868-sealed-packs-on-refs-of-their-own.md)), and a device not in step, its copy having no history in common with the workspace's: it adds its work by itself once it is on and has the workspace's history, or once its Kuraa is updated where that is older ([0962](../decisions/0962-health-says-a-device-not-in-step.md)); beneath, quietly, what it did bring up
to its version since it started ([0754](../decisions/0754-transitions-marked-to-go.md)), and the changes to the workspace itself made in the last 30 days from a server someone made their device or keeps their identity on, each with who, from which server and when ([0870](../decisions/0870-a-server-you-sign-in-to-is-trusted-as-your-device.md)); packages, people and computers, its groups and permissions, which feature does what where several
offer to; for its owner and admins, **Statistics**, folded until you open it: its files, their history, with the five files whose versions take the most room in it ([1147](../decisions/1147-ten-more-open-questions-tiff-components-and-looking.md)), how much this computer has sent to each device and received from it since Kuraa started ([1158](../decisions/1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md)), its people and rules,
how it syncs, with the Kuraa each device runs, and its records, each said in a line and counted
([0744](../decisions/0744-a-workspaces-health-in-settings-workspace.md), [1085](../decisions/1085-once-each-and-said-plainly.md)); the sites and the tablet's folders linked to it and your personal backup of it, which are yours alone ([1086](../decisions/1086-connections-a-line-each.md)); and removing it from the list; in the
workspace) and **Host** ([0485](../decisions/0485-this-host.md):
first the features switched for this device alone, as popup menus and the menu bar, with their settings, and which
navigation is drawn here where there is more than one, kept on this computer or in this browser; then the host's
settings, which only its owner changes, read-only in a browser signed in to a server), then **Components** (every
component the host has, in a tab for each level: You (with the document formats), Workspace and Device). Settings opens at
**You**, however it is opened (the sidebar's gear, ⌘, or Ctrl+,, ⌥⌘, or Ctrl+Alt+,), unless what opens it asks for another section: **Document settings…** and right-clicking a
file open it at the document, a component's link at its own settings
([0483](../decisions/0483-settings-open-at-you.md)). On a phone, the list of sections is a screen of its own, as the
phone's own settings have it ([0879](../decisions/0879-settings-on-a-phone-a-list-then-a-section.md)): the gear and the
menu's **Settings…** open it at the list, each section a row with what it is about beneath; a row opens its section,
whose **‹ Settings**, a swipe in from the left edge, or your browser's Back goes back to the list (at any width, Back goes out of a page in Settings, then closes it: [1149](../decisions/1149-ten-more-open-questions-bibliographies-and-back.md)); what asks for a section opens at that section, the list behind **‹ Settings**. To change several workspaces' settings in turn, open another
from Settings: by its key (⌘1, ⌘2…, as in [Workspaces](Workspaces-and-hubs.md)) or **Workspace** at the bottom left of the
window (on a phone, at the foot of the list of sections); Settings stays open on it, at the section shown ([0552](../decisions/0552-another-workspace-from-settings.md)). In the menu of the workspace's name, ⟳ at the right
of a workspace's row, where it syncs, syncs it now (with how many saves your backup lacks). A light left of the workspace's name
says how it syncs with your other devices and online copies: green, all is well; grey, this computer is offline (your
work syncs once it is back); yellow with a "!", syncing is delayed; red with a "!", it fails. A backup's sync that fails
in a way that may pass (its site not reached, say) is yellow while it is tried again, and red once it has lasted ten
minutes; one that needs you (a sign-in refused) is red at once ([0782](../decisions/0782-what-a-copy-and-a-backup-say-of-how-they-stand.md)). Syncing that has failed for an hour is in the mark at the window's lower right too (*Notes is not syncing*), whichever workspace is open, and the system says it once while Kuraa is not in front; both are gone as soon as it syncs again ([1114](../decisions/1114-notifications-shown-a-mark-its-list-and-one-bar.md)). The colour says what it does to your work, and
the words what to do or who does it ([0995](../decisions/0995-warnings-the-colour-says-what-it-does.md), changing [0858](../decisions/0858-a-testers-fourth-round-sync-words-tables-and-pastes.md)). Devices on Kuraas apart:
this one on the older is said, saying to update Kuraa here, red where no device that carries your work (the servers, or
with none, every other device) syncs with it, else yellow; another device on an older Kuraa is not said here, only on
that one, unless the servers are and none syncs with this one: red, saying to update it in Settings › You › Your servers
where you own or administer it, else that whoever runs it must. So with a server's other trouble (missing your work for long, its disk full): what to do there if you run it, else whose it is. The system's notifications say the same words as the light. Yellow and red say why
when pointed at, and pressed, sync again and open Settings where it is seen to; the workspaces' menu marks the same
two on a workspace's row. A workspace with nothing to sync with has no light. Its tooltip also says who else is here
([decision 0666](../decisions/0666-the-light-says-how-it-syncs.md)). In a document, each other person
in it is the first letter of their name in a circle of their colour, in the left margin on the line their
cursor is on (their name on hover); their cursor itself is shown only while they type
([decision 0436](../decisions/0436-others-quietly-in-the-margin.md)). While the connection is lost for more than a few seconds, a banner says so (*Connection lost.*), with how many
changes are waiting to be sent, if any, and **Try again now**. In a browser, a tab left open while its server was updated says so, with **Reload** ([1158](../decisions/1158-twenty-more-open-questions-exports-whole-peeks-by-a-key-and-a-newer-page.md)). Saving paused or failing (git busy outside the app) is a banner while it lasts. Kuraa also checks this computer's copy of each workspace's history, a minute after it starts and each day, and mends anything damaged or missing from your devices that keep a whole copy; where it cannot, the bar over the page says so, your files untouched ([decision 0826](../decisions/0826-history-checked-and-mended.md)). What nothing has read for a while is read through a little at a time, a few megabytes every ten minutes while Kuraa is open and not saving battery, so there is no day on which a device reads everything; everything is read at once only where something happened to the disk: the computer went down with the workspace open, the folder was restored from a backup or copied, or a check found something wrong ([decision 1081](../decisions/1081-history-read-through-a-little-at-a-time.md)). A file of its own that Kuraa cannot read (a disk's error, a permission) is never taken for one not there: what it was doing stops, saying which file, rather than writing over it, or saving a file it could not look at as deleted. One it reads but cannot make sense of is moved aside beside itself (`<name>.unreadable-<time>`) where Kuraa can make it again, and otherwise left as it is for you to look at ([decision 0832](../decisions/0832-no-step-taken-on-a-guess.md)).
Passing news (an outside edit merged) appears as a note in the corner; an outside edit that
conflicted has **Open** and **Compare** in its note. Errors are said in plain words, with what was
actually said behind **Details** ([decision 0044](../decisions/0044-polish.md)).

## Past versions

A past version opened from **History** (shown by its date and who made it) can be compared with the
document now (**Compare with now**: changed paragraphs, the words in them marked) or restored
(**Restore this version…**: an edit like any other, which everyone sees and ⌘Z undoes;
[0043](../decisions/0043-past-versions.md)). A PDF, a picture and an Office file have **History** in their ⋯ menu too: a version is
shown in the file's place, to read, and restored, the version it takes the place of kept ([1160](../decisions/1160-formats-and-files-closed-video-sheets-pages-and-versions.md)).

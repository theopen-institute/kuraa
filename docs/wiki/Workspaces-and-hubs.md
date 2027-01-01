# Many workspaces: a hub

A hub serves many workspaces at one address and token, and lets people add them from the app
([decision 0029](../decisions/0029-hub.md)):

```sh
pnpm host --workspaces ~/research --static apps/web/dist
```

In the app, the workspace's name at the top of the sidebar switches between them and adds new
ones: a new folder (made a git repository, inside `~/research`), or a workspace someone shared,
joined with their invite link. In the desktop app, **File › Add a workspace…** opens the same choice
([0487](../decisions/0487-file-add-a-workspace.md)). **Invite people…** (there, and in the menu) makes an invite link
for the open workspace, to send to whoever should join it, or to show as four words (**Show as
words**) for someone with Kuraa open now to type in Add a workspace
([0171](../decisions/0171-pairing-words.md)); another computer of yours is added the other way round:
it shows the words, typed in Settings › You › Add a device… on the device holding your identity
([0454](../decisions/0454-one-place-holds-your-identity.md)). The desktop app works this way by itself:
new workspaces go in `~/Kuraa Workspaces` (or `--workspaces <folder>`), and **Open a folder…** adds
any folder on the computer. A workspace made **End-to-end encrypted (experimental)**, or encrypted later with Encrypt end
to end…, carries its sealed work between devices on git refs of its own (*sealed refs*), as do private files sealed in a
workspace that is not, and your settings. One sealed before that on pack logs goes on to them by itself: one
device sends a full copy of a space, the others only what they add to it, and a new full copy is made from time to time;
each full copy is checked to hold the whole history by itself, and one missing a part is not read (or, this device's
own, not sent), said in Health. What someone wrote who reads a space no more is kept until a full copy holds it. What devices
wrote before still comes in, and each of those older logs is deleted once its work is known to be on sealed refs; one
that stays more than a week is said in Health. Each device reads through the sealed copies it keeps a little at a time ([1081](../decisions/1081-history-read-through-a-little-at-a-time.md)); what is
damaged it has again from another device, or, where none has it, seals again from its own history
([0868](../decisions/0868-sealed-packs-on-refs-of-their-own.md); pictures, PDFs and other binary files of 64 KiB or more are sent on their own, each version once, not inside the
copies; a `.gitattributes` line such as `*.dta text` keeps a kind with the text). **Add a workspace › Repository** copies a git repository by its address
(`https://github.com/you/notes`, or an SSH address) into a new folder there, its history with it, on its `main` branch
(else `master`, else its only one): a private one with the token you gave Kuraa for its site (Settings › Workspace ›
Personal backup), or your own git sign-in for an SSH address. Its address stays its remote `origin`, which Kuraa
neither pushes to nor fetches from by itself, unless you tick **Back up my work there**, offered where a token for its
site is kept ([1153](../decisions/1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md)). An address that is the personal backup of one of your workspaces brings
that workspace back instead, the same workspace, as **Your workspaces** does
([0788](../decisions/0788-a-workspace-from-a-repository.md)). A folder that is a copy of a workspace that syncs (copied from another computer, sent by
someone, or a duplicate of one on your list) is never opened as the device it was copied from: Kuraa asks first, and
opens it as this computer's own copy where you are in that workspace, else as a workspace of your own that syncs with
no one ([0696](../decisions/0696-a-copied-folder-is-not-that-device.md)). **Duplicate…**, beside Rename workspace… in
Workspace settings on a computer of your own ([0953](../decisions/0953-a-testers-reports-of-20-december.md)), does this in one step: it copies the open workspace's folder beside it (as
*name* copy), with its files and its history, and opens the copy as a workspace of your own (without the original's encrypted copies, which only the original uses: [0868](../decisions/0868-sealed-packs-on-refs-of-their-own.md)). Past versions of large files this device
doesn't keep are fetched first; where they can't be, Kuraa names the files and asks whether to copy without those versions
([1071](../decisions/1071-a-copy-made-with-its-whole-history.md), [1074](../decisions/1074-a-workspaces-separate-copies-shown.md)). Where others are in the workspace, tick **Keep everyone’s
place in the copy** for one they can be invited to, with the permissions they had; the two then list each other under People. Tick **End-to-end encrypted (experimental)** there, or
under Make a copy…, for a copy that is end-to-end encrypted
([0914](../decisions/0914-a-workspace-unsealed-by-its-owners-choice.md); *Working together*). A workspace Kuraa makes, joins or copies
keeps its git folder (its history, settings and what this computer keeps for it) beside its folder rather than in it,
on the same disk, in its person's folder: in `~/.kuraa/people/<folder>/repositories` on the computer's own disk, or in
`.kuraa/<account>/people/<folder>/repositories` at the top of another disk (that disk's `.kuraa/<account>` is to it what
`~/.kuraa` is to the computer's own, as a disk is shared by every account that mounts it; used only where it is this
account's alone, never a link nor another account's, else the computer's own as for a network share:
[0973](../decisions/0973-the-rest-of-the-audit-closed.md)), the folder holding a small
`.git` file that points to it. Histories kept where everyone's were before each person had their own
(`~/.kuraa/repositories`) and not moved over by 0.35 stay there, and work so
([0705](../decisions/0705-every-person-in-a-folder-of-their-own.md), [0980](../decisions/0980-transitions-due-at-0-36-dropped.md)). A workspace made before 0.28 and not opened since keeps
its git folder in it, as does a repository someone keeps themselves, and works so. A folder zipped or sent carries its files, not its history, keys or who
is in it. A folder moved by hand is followed when it is next opened (on a Mac, a bookmark finds it after a move or a
rename on its disk); one that cannot be found asks *Where did it go?*, with **Find it…** or **Take it off the list**
(its history then goes to the Trash). A duplicate is asked about and given a history of its own, and a workspace
deleted takes its history back into its folder before it goes to the Trash
([0700](../decisions/0700-a-workspaces-history-beside-its-folder.md)). To give someone not in it a copy, zip its folder
as any folder: since 0700 it holds no history, no keys and no one's names, only the files and the workspace's settings
under `.kuraa/` ([0876](../decisions/0876-the-invite-and-move-pages-say-less.md), which took away Send a copy…). `pnpm dev` keeps its own repositories beside its
workspaces (`KURAA_REPOSITORIES`).
A workspace in a folder iCloud Drive, Dropbox, Google Drive or OneDrive
keeps in sync says so, as those services hold back its files while they upload them (it can take
minutes to open), and **Move it…** moves it into that folder (0103). Such a folder
opened with Kuraa on another computer is refused there: two computers cannot work in one folder, so share the workspace
through Kuraa instead ([1000](../decisions/1000-what-the-review-of-21-december-found.md) B8); to use only its files,
move the folder out of the service's first. Where another computer took a folder of yours all the same (an older Kuraa
did), choosing the workspace offers **Take it back…**, as long as its whole history is still on this computer: the
folder is this computer's again, the other computer keeps its own history of it, and what changed in the files comes in as
changes made outside the app. Kuraa never does it by itself. Creating one says each step as it goes, with
the seconds it has taken: making the folder, handing it to each server ticked, making its backup repository on
GitHub, so you can see which one is slow ([0534](../decisions/0534-adding-a-workspace-says-how-it-goes.md)). Taking
the open workspace off the list (Settings › Workspace › **Remove this device from this workspace…**) switches to
another one at once, while this computer finishes syncing it and closes it. Its folder stays, unless you tick **Also
move its folder to the Trash** (on a device with no Trash, such as an iPhone, **Also remove its folder**: kept 30
days, then deleted); the dialog says so first where this device has work no other device has yet
([0545](../decisions/0545-a-workspace-deleted.md)). A device that let past versions of large files go does not count as
having it all ([1091](../decisions/1091-a-device-that-let-versions-go-holds-not-all.md)).

**Delete this workspace…** (Settings › Workspace, under the other two) is there for a workspace no one else is in.
It takes it off all your computers: this one at once, the others as they hear through your settings, and each moves
its folder to the Trash (the Recycle Bin on Windows). A device with no Trash, such as an iPhone, keeps the folder for
30 days in *Deleted workspaces*, beside its list of workspaces, then deletes it. It stays deleted, whatever a computer
that was off at the time writes of it later. To have it back, take its folder out of the Trash and open it (**Open a
folder…**), press its **Put back…** in Settings › Host, *Disk use*, where Kuraa keeps it, or join by a link to it: it is a workspace of yours again, offered to your other computers
([1000](../decisions/1000-what-the-review-of-21-december-found.md) B10). Your personal backups of it are
kept. A server that holds it is taken out first (People › the server › **Remove from workspace…**), so it deletes its
own copy; until then, Delete says so and does nothing. **Leave this workspace…** chosen by its owner, alone in it,
points to Delete (0545).

**Your workspaces follow you** ([0376](../decisions/0376-your-workspaces-on-all-your-computers.md)). Each
workspace you are in that another computer of yours holds, and this one does not, is offered in **Settings › You ›
Your workspaces**, under *On your other devices*, with **Copy here…**; chosen, a dialog says it will be downloaded
and from where. That is the one place: the workspaces' menu, Add a workspace and the page shown with no workspace
here list only what is on this device
([0880](../decisions/0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md); the welcome
still offers them as you sign in, [0387](../decisions/0387-welcome-offers-your-workspaces.md)). Nothing is copied
until you ask. It comes from a device connected now if one is, else from the one heard from latest; a device removed
in Settings › You is not named, and one long silent, such as the old copy of the app on a phone where it was deleted
and installed again, is named last until you remove it there
([0464](../decisions/0464-offered-from-devices-still-about.md),
[1088](../decisions/1088-settings-written-as-something-changes.md)). One shows once this computer's settings have synced
with a computer that holds it, which can take a few minutes; Settings › You shows *On your other devices* only while
there is a workspace to copy ([0763](../decisions/0763-settings-says-your-other-devices-only-with-one-to-copy.md)).
A workspace opened from a folder and never shared shows once it syncs (someone invited to it).
While one is being copied here, the menu shows it greyed, with a turning sync icon after its
name; pointed at, the icon says how it goes: *Finding your other device…*, *Connecting…*, *Downloading 45%, 12.3 MiB…*,
then *Opening…*. Chosen, it opens once ready. The notice at the foot of the window says the same
([0534](../decisions/0534-adding-a-workspace-says-how-it-goes.md),
[0562](../decisions/0562-a-workspace-not-ready-greyed-with-a-sync-icon.md)). A large workspace takes as long as it takes: its
copy stops only once nothing has come for five minutes.

A join by an invite link that was cut short (Kuraa closed, or no device that could let you in was online) is gone on
with by itself, again at each start and now and then while Kuraa runs. Meanwhile the menu shows it greyed too, as
*Workspace from Ada’s Mac* (the device that made the link), its icon saying *Joining again…* and what it waits for.
If the link will never let you in (expired, revoked, used by someone else), Kuraa says so once, with why: ask for a
new link ([1040](../decisions/1040-joining-leaving-and-coming-back-on-one-set-of-rules.md)).

As Kuraa starts, it opens the workspace you had on screen first, then the others together once its first screen is
shown, a few seconds at most; what changed in their folders while Kuraa was not running is looked for after that too,
one workspace at a time. The menu shows them as it shows any other, not as loading: they are on the device already. One
chosen before it has opened is opened at once, and shows its files as soon as it can
([0741](../decisions/0741-the-workspace-shown-opened-first.md),
[0917](../decisions/0917-the-other-workspaces-ready-as-they-open.md),
[0986](../decisions/0986-the-starts-other-work-after-the-first-screen.md)).

Where none of your computers that hold it answers (it is off), it comes from a server that holds the workspace
instead, as its records name them, and the notice says so (*Mateo's Mac is not on, so from the workspace's server,
kuraa.mateo.lol…*); then from its personal backup, where it has one
([0789](../decisions/0789-one-of-your-workspaces-from-its-server.md)). A workspace sealed to its servers comes from
one only where there is no backup: its files arrive once another device of yours, or of someone in it, is on, as the
notice says.

In a browser signed in to a server ([0467](../decisions/0467-a-seat-asks-your-computers-for-your-workspaces.md)),
the server cannot see that list: it is sealed with a key only your computers and phones hold, never a server, even
one that is a device of yours. There, **Ask your other devices…** (under *Your workspaces* in Settings › You) has the
server ask your computers connected to it, as the device of yours it is, signing with its own key, and lists what
they answer, each with **Copy here…**; copying one is asked of them the same way. A browser opens nothing of the list
itself: it holds no key of yours ([0702](../decisions/0702-one-holder-and-devices.md), which ends 0583's way). Once
listed, the server keeps the names it was given, so after it restarts Settings › You still lists them without asking
again; **Ask again…** there brings the list up to date
([0649](../decisions/0649-a-seat-keeps-your-workspaces-listed.md)).

**Settings › You › Your workspaces** arranges the menu ([0484](../decisions/0484-your-name-chosen-where-you-export.md): one section with those on your other devices): drag a workspace to its place (or move it by its ↑
and ↓). Under each name is where else the workspace is: your other devices and its servers, or *Not on your other
devices* ([1025](../decisions/1025-settings-met-again-and-where-each-workspace-is.md)). The first nine in the menu open by a key, by their place: the first with ⌘1, the second with ⌘2, and so on (Ctrl on
Windows and Linux; ⌃⌘ in a browser on a Mac; none in other browsers, whose tabs have those keys), in Settings too, which
stays open on the workspace opened ([0552](../decisions/0552-another-workspace-from-settings.md)), and in Go to file,
which closes as the workspace opens. Each row shows its
key, and moving a workspace moves its key. The menu lists them as they were added until arranged, and one added since
goes at the bottom. **Untick the box at a row's right to leave that workspace out of the menu**: it stays on this
device, greyed in the list so it can be ticked again, and in Move to…, but has no key; the open workspace is listed
in the menu whether or not ([0880](../decisions/0880-workspaces-hidden-from-the-menu-and-yours-elsewhere-in-settings-alone.md)).
In the desktop app, the menu bar's **Go** lists the same workspaces beneath Back and Forward, each with its key, the open
one greyed; and Go to file lists them after `>`, under *Workspaces*, so those after the ninth open by the keyboard too
([0909](../decisions/0909-the-workspaces-in-the-go-menu.md)).
The order and the boxes are your setting, the same on all your computers, unless you choose **This device** beside
it ([0394](../decisions/0394-workspace-keys.md), [0463](../decisions/0463-workspaces-in-the-order-you-give-them.md),
[0532](../decisions/0532-workspace-keys-by-their-place.md)).

**A workspace has one name, the same for everyone in it**
([0061](../decisions/0061-one-name-for-a-workspace.md)). Whoever makes it names it; it is kept in
the workspace itself, in `.kuraa/workspace.json`, so whoever joins sees it by that name and is not
asked for one. **Rename workspace…** in the menu renames it for everyone: the rename is a commit,
crediting who made it, which reaches every device as any change does, and each device's list of
workspaces follows. A workspace made before then goes by what each device calls it until it is
first shared (its first invite link names it, as that device calls it) or renamed. Two renames at
once keep the first of them, the same on every device, until someone renames it again.

**Its folder is called by its name** ([0847](../decisions/0847-a-folder-called-by-its-workspaces-name.md)):
`Writings` is in `writings` (or `writings-2`, where that folder is taken), a joined workspace
as soon as it is copied, and a renamed one is moved with its name, on every device it is on (closed
and opened again for it, a moment's wait). Only folders Kuraa named, in the folder new workspaces go
in: one opened with **Open a folder…**, or one you moved or renamed yourself, stays as you called it.

## A workspace's parameters

A workspace's own file, `.kuraa/workspace.json`, holds its name
([0061](../decisions/0061-one-name-for-a-workspace.md)) and may hold **parameters** beside it, how the workspace
behaves, the same on every device ([0878](../decisions/0878-workspace-parameters.md)):

```json
{"name": "Writings", "parameters": {"naming": "file", "search": "built-in"}}
```

- `naming`: `title` (the usual: a document is known by its header's title, its file a slug of it) or `file` (a
  document is known by its file's name, which is its title as typed: no title line in it, ＋ asks the title first,
  Rename… renames the file).
- `search`: `view` (the usual: Search opens over the files from the magnifier) or `built-in` (its field is above the
  files always; Return there, with nothing found, makes a document of what you typed and opens it).
- `order`: `title` (the usual: files by their titles) or `newest` (the last changed first in each folder, folders by
  name before them; [1108](../decisions/1108-ten-open-questions-answered.md)).
- `reads`: files read by a type of your choosing, whatever would read them otherwise, by extension: `{".txt":
  "pandoc-markdown"}` opens `.txt` files as Markdown, in the editor, titled, searched and merged as Markdown
  ([0888](../decisions/0888-a-notes-workspaces-txt-notes-read-as-markdown.md)). As it changes how files are merged, a
  change to it applies as the workspace is next opened; a type this device does not have is passed over.

A workspace of a kind presets them: Kuraa Notes' workspaces are named by `file`, with search `built-in` and the `newest` first, and `.txt` read as
Markdown, as the notes app reads them, so that notes kept as plain text by other apps open in the editor. A parameter
the file leaves out keeps its usual value (or its kind's); a Kuraa from before 0878 passes them over. Settings › Workspace ›
**Files** sets them, `reads` for `.txt` files alone ([1153](../decisions/1153-twenty-more-open-questions-search-by-picture-licences-and-what-was-not-kept.md)); any
other is set in the file by hand.

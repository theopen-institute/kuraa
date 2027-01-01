# On several devices: working together

A workspace can be on several devices at once, each running its own host, with no server in
between ([decision 0028](../decisions/0028-peers.md)). A workspace syncs once it is shared:
inviting someone to it, or joining it from an invite link, makes it so, for good. One on this
computer alone has nothing to sync with, so there is no setting for it
([0048](../decisions/0048-shared-workspaces-always-sync.md)). When people on two devices
have the same document open, they edit it together live, in one session of it; what is done apart
reaches the other devices through git as soon as they meet, and their sessions become one
([0077](../decisions/0077-one-leader-per-room.md)). Merges read documents and never stop: a passage both
sides changed differently stays in the document with both versions and, below them, what both started
from, to choose between there; a paragraph one side moved and the other changed is changed where it was
moved to, and prose rewrapped on one side merges with words changed on the other
([0025](../decisions/0025-merging.md), [0247](../decisions/0247-merge-version-9.md)).

```sh
# On the first device (inviting makes the workspace shared; its host syncs it from then on):
pnpm host invite --dir ~/research/notes          # an invite link for one person, for a week, as a member
pnpm host invite --anyone --forever --dir ~/research/notes   # or for anyone with it, with no expiry
pnpm host invite --admin --dir ~/research/notes  # who joins by it is an admin
pnpm host invite --read-only --dir ~/research/notes  # who joins by it only reads (0508)
# On another device:
pnpm host join kuraa-invite:… --dir ~/notes      # fetches the workspace
pnpm host --dir ~/notes --static apps/web/dist
```

**A workspace has an owner, admins and members** ([decisions 0066](../decisions/0066-permissions-without-a-centre.md),
[0070](../decisions/0070-an-owner.md)). The owner, whoever made the workspace, is the one admin
who makes and unmakes admins; they hand the role to someone else with **Make owner…**, staying an
admin.
Unless a permission says otherwise, everyone reads everything; only admins invite people, remove devices, make others admins or
members or take them out, and say who may change a file or folder (Workspace settings' **Permissions**, below its **Groups**; a
file's **Document settings** or a folder's **Permissions…**, or `pnpm host rule chapters/ Ada group:editors`; `rules` lists
them, `group` manages groups). Where nothing is said, anyone may change it. A document you may not
change opens read only, marked **Read only** at its top right, its tooltip saying who may; you can still select its words and comment on them, as yours. Making, renaming, moving or deleting what you may not change is refused, saying so. A change by anyone else (made outside the app) is kept out
where it comes in: every device's merge keeps its own version of the file, and the change stays in
the file's history, listed as *not kept*, to read and for someone who may change it to restore; its
maker is told, over the page wherever they are in the workspace, with each file to open or, where it is not there, to
save a copy of; not of a move or a deletion, which lost no text ([0072](../decisions/0072-ranks-devices-and-changes-not-kept.md),
[1084](../decisions/1084-changes-not-kept-said-wherever-you-are.md),
[1098](../decisions/1098-only-lost-text-said-as-not-kept.md)). Changes to the
policy go into one order that every device agrees on, and each counts as everything before it in that
order says; one refused there is listed in Workspace settings (to the owner and admins, and to whoever made it), where
whoever may can **Make it again**. Once the workspace's **primary device** (one of its owner's: the one that made the workspace, unless they chose another) has placed it in a checkpoint, it is settled: a late change from a
device that was offline goes after it, never before
([0903](../decisions/0903-the-policy-settled-by-checkpoints.md), after [0504](../decisions/0504-the-policy-settled.md),
which replaced [0078](../decisions/0078-restrictive-wins.md)'s "the one that gives less counts"). While that
device is away, nothing settles (the changes count all the same); People says since when something waits; if that device is
lost, its owner signs it out in Settings › You and another of their devices takes over (where they have several left, the one they choose under People, **Make this the primary device**); if it was one of the owner's devices before that device signed in again, People says so on their other devices, and **Make this the primary device** there signs that earlier sign-in out too ([1044](../decisions/1044-a-primary-device-left-behind-by-a-sign-in.md)); to move it off a device seldom open, the owner chooses **Change the primary device…** under Statistics (Settings › Workspace) on that device. What someone taken out, or a dropped, revoked or lost key, signs after that counts for
nothing anywhere; merges are made again by every device that brings them in, so none can slip a
change past the rules. How every device works the policy out, and how it travels between them, is in [The policy](Policy.md).

**Who can edit documents** ([0508](../decisions/0508-people-who-only-read.md)): everyone in the workspace, or
only the people an admin chooses, the first row of Workspace settings' **Permissions** (the whole workspace's say on
editing, beside the line on who reads it), with **Groups** beneath. Choosing changes no
one's say at once (everyone in it then is ticked); an admin unticks whoever should only read, and an invite
link says **Read and change** or **Only read** for whoever joins by it. Someone who only reads sees
everything and comments, as theirs, but whatever they change reaches no one else; each document is marked
**Read only** at its top right, its tooltip saying which admin to ask ([0639](../decisions/0639-read-only-a-quiet-mark.md)). Admins can always edit. A **Read and change** link keeps its word whenever it was made:
whoever joins by one made while everyone could change things can still change them once people are
chosen ([0729](../decisions/0729-a-change-link-keeps-its-word.md)), so neither the choice nor a first
**Only read** link asks first. Behind it is an ordinary group (`can-change`) and the
whole workspace's permission naming it and the admins, which the app shows as people ticked;
where that permission names anyone else, Who can edit documents says whom, with **Change…** to set it. Wherever you
may not make a file (only reading, or a folder whose permission names others), ＋ is not offered, a
folder's right-click menu has no New file…, New folder… or Add files…, and files dropped or pasted there
say so and make nothing.

**Devices are in as their people are** (0072): a computer is in the workspace where its key is
vouched for by someone the workspace has in it; taking someone out takes their computers out. A computer is
removed by its own person alone, and from all their workspaces at once
([0433](../decisions/0433-your-devices-and-a-device-removed-comes-back.md),
[1041](../decisions/1041-a-persons-key-and-three-acts.md)): its key revoked, and it comes back by signing in again
on it. No one removes one computer of someone else's, or one computer from one workspace only: an admin takes the
person out, and invites them back. Workspace settings list recent removals; each opens to say who has heard of
it so far and who not yet ([0503](../decisions/0503-people-said-by-their-dots.md)).

**Permissions** are on files and folders ([0069](../decisions/0069-permissions-on-files-and-folders.md)):
a file's **Document settings** (its right-click menu) or a folder's **Permissions…** (its right-click menu) say who can
read it and who can change it, each its own or as the folder above says (the nearest up the tree
counts). Who can change anything is the admins' to say; who reads a file, whoever may change it;
who reads a folder (and so what is made in it, which goes straight to its readers), the admins'.
Permissions go with a file or folder when an admin moves it (anyone else is told they cannot move
what has its own). The file list marks what fewer read (a lock) or fewer may change (a pen), and
Workspace settings' **Permissions** lists them all. A permission about something private names it
by a hash, so members who cannot see it do not learn its path.

**Who can read a file**: everyone in the workspace, only you (and the owner), or people and groups. A file read by fewer is kept in a *space*: a
history of its own in the repository (`refs/spaces/…`), which devices send only to the devices
of the people who may read it, so no one else's device ever has it, nor its history. On your
device its files lie in the folder with the rest, marked with a lock in the file list, and kept
out of plain git's way (the git folder's `info/exclude`). A folder read by fewer holds a space of its own:
changing who reads it moves nothing, sends its history to whoever is added, and sends nothing new to
whoever is taken out (0072). Code run for a document cannot see files fewer people read than the
document, and nothing of a space goes to a personal backup.

**New private file**, in ＋'s menu (right-click ＋) and a folder's, makes a document only you read, in a space of its
own from the start, so nothing of it, not even its name, reaches anyone else; add people later with its
**Permissions…** ([0687](../decisions/0687-new-private-file.md)). The workspace's owner still reads it, as they read
everything, which the app says the first time (until you tick **Don't show this again**) and beside the file after
("Only you and the owner can read this document"). The owner's file list leaves out files whose readers do not
include them, to keep it tidy: Workspace settings lists them under **Not in your file list**, each with **Open**.
The owner and admins have **New private folder** beside it: what is made in the folder is read by whoever made the folder
alone ([1111](../decisions/1111-ten-more-open-questions-answered-again.md)).

**Private files can be end-to-end encrypted** while the rest of the workspace is not
([0938](../decisions/0938-private-files-sealed-in-an-unsealed-workspace.md)), so that its servers keep and pass them on
without being able to read them. It is experimental, off, and the owner's to turn on: **Encrypt private files end to
end (experimental)**, under **Privacy** in Workspace settings. It covers every file read by fewer than everyone, those
there already and those made after. The owner still reads them. It protects from then on: what a server read before it
has read, and a file everyone could read until now leaves its name and earlier versions in the workspace's history,
which its **Permissions…** says. Links to a private file from documents everyone reads, and what the shared library
keeps of it, are not encrypted. Turned off, files encrypted already stay so, and new ones are not.

**Links to a file fewer people read** are kept: whoever writes one reads the file. To someone who doesn't, the link is
muted and says **Not available to you**, and following it says so rather than opening anything; where nothing of the
file reaches their device (someone else's private file), it is simply not found. Moving or renaming such a file updates
the links to it, and the history everyone reads says only *Links follow a moved file*, naming neither its old path nor
its new one ([0960](../decisions/0960-links-to-private-files.md)).

**A workspace is not end-to-end encrypted unless its owner chose it**
([0914](../decisions/0914-a-workspace-unsealed-by-its-owners-choice.md); the app said *sealed* until
[0954](../decisions/0954-end-to-end-encrypted-said-not-sealed.md), and the records and the code still do): its owner and its
servers can read everything in it, a server hands a newcomer its history in the clear, and it keeps no sealed packs.
**End-to-end encrypted (experimental)** is the owner's choice ([decision 0073](../decisions/0073-encrypted-spaces.md),
step 5): a box, off, under **New workspace…**, under **Make a copy…** and under **Duplicate…** beside Rename workspace…
in Workspace settings; or later, for good, **Encrypt end to end (experimental)…** under Privacy. End-to-end encrypted,
a workspace is read by each file's readers alone. A workspace that is encrypted already stays so; one made before
Kuraa 0.31.1 and never sealed is no longer sealed by its owner's device by itself. Update Kuraa on all your devices
before making a workspace: a Kuraa before this one, on a device of the owner's, seals a new workspace as the owner
opens it there. **Privacy**, under Workspace settings, says whether the workspace is end-to-end encrypted and whether
its owner can read everything, and is where the owner changes either; an encrypted workspace stays so, and everyone in
it needs Kuraa 0.31 or later to keep syncing. In an end-to-end encrypted workspace
the owner reads only what names them, and the workspace's servers know who is in it, never what is in it: they keep its
files and history without being able to read them, and members' computers merge each other's changes
(*Servers*, [0757](../decisions/0757-the-workspaces-own-history-sealed.md)). A new private file is then yours alone, and nothing is said first. The owner may still read everything,
as the workspace's rule: **Owner can read everything**, under **Permissions**. Files made after it are
the owner's to read at once; for each file already there, its readers are asked, under **Permissions** (**Yes**,
**No**, or all at once) or in the file's **Permissions…**, and the owner reads it once one of them says yes. The rule
is said to everyone in the workspace, under **Privacy** in its settings. Choosing who reads a file then offers **The workspace's owner**, whoever has the
role. Turned off, the owner reads only what names them from then on, keeping what they had.

In a sealed workspace every member's computer passes on, sealed, the files it does not read, as a server does
([decision 0073](../decisions/0073-encrypted-spaces.md), step 6): two readers who are never online at the same time
sync through any computer that meets them both, with no server. So a computer keeps a whole copy of the workspace,
open where it reads, sealed where it does not; a phone keeps only what its person reads, and passes on nothing. What a
colleague's computer learns of a file it cannot read is what a server learns: that it changes, when, and by whom, never
what is in it.

**Who is in** is a signed policy every device holds alike, so no device takes
a removal from someone who is not an admin. Whoever makes a workspace is its first admin, and its
owner. An invite link puts whoever joins
by it in as a member, or as an admin (`--admin`, or the checkbox in the app), and in the app as one who
changes things or only reads (above); it is for one person
(the first device it lets in uses it up; a second let in at the same moment is told its link was used first, and joins again by a new one: [1061](../decisions/1061-out-without-a-word-said.md)) or for anyone who has it, and lasts a day, a week
(`--hours`) or forever (`--forever`), unless revoked (`pnpm host revoke-invite <id>`; `pnpm host
invites` lists them). A running device of someone who could have made the link lets its holder in: an admin of the
workspace (of the group, for a group's link), the owner for a link that makes admins, or the workspace's server for a
link for one person. Others' devices leave it to one of theirs, and the person joining waits for one to be online
([0711](../decisions/0711-only-those-who-may-invite-let-people-in.md)): a link's expiry is the clock of the device
letting someone in, so it is trusted only to those who could make a new link anyway. A link does not
carry the workspace's secret: the device that lets its holder in gives it. It stays as it is when someone is removed:
they are let in nowhere and sent nothing, and can still find where the workspace's devices meet
([0050](../decisions/0050-networking-review.md), [1056](../decisions/1056-a-workspaces-secret-that-stays.md)). Removing someone, or a computer, also revokes the
link for anyone they joined by, as they hold it still: anyone else who had it is given a new one. To close every other
invite link still open too, in case they have one, tick the box in the Remove dialog; a computer lost or stolen closes
them all. Anyone sent one who has not joined yet is then sent a new one
([0659](../decisions/0659-links-after-a-removal.md), [0676](../decisions/0676-every-open-link-closed-on-a-removal.md)).
A link made by a computer since blocked lets no one in. Someone taken out by another comes back only by a link for
them alone, or an admin's adding them, not by a link for anyone; and a group admin's link puts in the group only
someone already in the workspace ([0702](../decisions/0702-one-holder-and-devices.md)). A link for a workspace this
computer is in already (one for someone who may change it, given to someone who only read, say) lets the copy here in
where it is: no second copy, and the link's grant counts for it once a device that may let someone in by the link is
online ([0883](../decisions/0883-a-device-in-already-let-in-by-a-link.md)).

Joining in the app says how it is going: looking for a computer the workspace is on, being let in,
copying, opening; and, on a network that makes direct connections take a few tries, that it may take
a minute or two. The joined workspace goes on with the connection the join made. Devices tell each other whom they
are connected to: a device reached through another shows as "online, through" it, its work reaching
you that way, and while one is missing the workspace is looked up again, less and less often
([0049](../decisions/0049-joining-on-slow-networks.md)).

A join copies the workspace's history from a computer of someone in it. Where none of it comes (the copy stopped, or
only a sealed workspace's server was there, which holds it sealed), you are in the workspace all the same, and its
history comes as soon as one of its computers is online, after a restart too. Until then the app says the workspace is
*still being copied*, under its name in the sidebar and in the menu of workspaces, with what it waits for: one of its
other devices online with Kuraa open (named, where the app knows which), room on this device's disk, or its history
coming in. As it comes, a bar there shows how much has come of what there is ("120 of 480 MB"), and where nothing
has come for half a minute or more while connected, it says so; it carries on by itself
([0927](../decisions/0927-a-first-copy-shows-how-far-it-has-come.md)). In a sealed workspace, history that has come
but that no other device has given this one the key to yet is said to be *here, but locked*, until one does
([0961](../decisions/0961-a-copy-that-cannot-fill-says-why.md)). Nothing can be written in it meanwhile, so that nothing written there starts apart from the workspace. A copy an older Kuraa left that way, written in, is mended as it updates: what was written in it is carried
onto the workspace's history, a document of the same name kept beside the workspace's
([0846](../decisions/0846-a-copy-holds-the-workspaces-history.md)).

Two computers whose networks keep them from connecting directly (some office, campus and phone
networks) connect through another device of the workspace that reaches both, which passes on what
it cannot read, or through a relay: the workspace's other computers on ordinary networks offer one.
**Devices** says how each device is connected (on this network, by its address, through another
device), when an offline one was last seen, that one was on and no direct connection got through to it (*can’t be reached, was on 14:05*, [1157](../decisions/1157-twenty-more-open-questions-documents-included-pictures-coded-and-devices-not-reached.md)), and when this computer's network is the problem
([0053](../decisions/0053-reaching-each-other.md)). Beside it, each device says whether it has what was written on
this computer: *synced*, *syncing…* for a moment after a change, *not synced since* a time where it has not taken it
in, and, offline, when it *last synced* ([0551](../decisions/0551-a-device-says-when-it-last-synced.md)). A workspace on only two computers needs one run elsewhere: `pnpm host relay`
runs one and prints its key, to name in Settings (Other computers › Advanced) or with
`--relay`. A workspace's server runs a relay that keeps its key, and names it to the members, so that every invite link
names it too. A device joining, which has none of the members' ways yet, gets through it: the device that answers it
names that relay, as does the joining device from its link, and the words' offer from the link it carries, and each
connection goes through the server until a direct one works
([0850](../decisions/0850-joining-through-the-workspaces-server.md)). Words for your own devices (Add a device…, Move…)
and for your servers go through your workspaces' servers' relays the same way; where no server holds a workspace, its
invite dialog says that its link and words need the two computers to connect directly
([0867](../decisions/0867-pairing-words-of-your-own-go-through-your-relays.md)). Computers on the same local network find each other there too, with or without the
internet. All the workspaces on a computer share one connection to the DHT, which remembers the
nodes it knew for next time ([0050](../decisions/0050-networking-review.md)). A device that connects to one of yours
without being of the workspace learns nothing of who it is or which workspace it is in, not even the workspace's ID
([0136](../decisions/0136-what-a-review-of-the-whole-application-found.md),
[0674](../decisions/0674-a-hello-names-its-workspace-only-to-its-own.md)). On the DHT, a member's device is under a key
of its own for each week, which only the workspace's members can work out, and says whose it is once connected; a
server, and a device still joining, is under its own key, as it is found by it
([0677](../decisions/0677-a-device-key-of-the-week.md)). A device of a release from before that does not sync with
one after it: update them all.

In the app, Workspace settings' **People** lists the people, by role (owner, admins, members), and
**Servers** beneath it the servers, each online or not ([0068](../decisions/0068-people-and-their-computers.md),
[0111](../decisions/0111-people-first.md)); nothing on the list changes anything. Each opens a view of
their own: their role (a menu, for whoever may change it), their computers, each with how it is
connected and, for one of your own, **Remove…** (the same dialog as Settings › You's, below), and
**Remove from workspace…** (they can be invited back). Someone who lost their identity, and its recovery key, makes a
new one and is recognised as its successor ([0738](../decisions/0738-a-lost-identity-succeeded.md)). Their place as a
member: on the lost identity's view, an admin sure it is them chooses **Lost their identity key?** › **Invite back in their
place…**, a link for one person whose holder takes the old one's place as they join: its groups, roles and what it
could read and change, the old identity taken out, and the new one shown as *continues …*. Where the new identity is
in the workspace already, the same section gives it the place there and then (*Already here with a new identity key?*,
**Give them the place…**: [0752](../decisions/0752-a-new-identity-made-in-place-of-a-lost-one.md)). Two identities of one person (one made on each of two devices, say) are not merged: they keep one, and in each workspace where the other has a place, an admin gives that place to the one kept the same way, the other then signed out of its devices ([1002](../decisions/1002-a-testers-reports-of-21-december.md)). The owner gives an admin's place; the owner's own is never given
([0686](../decisions/0686-a-new-identity-takes-a-lost-ones-place.md)): ownership passes only by someone **claiming**
it ([0753](../decisions/0753-recovery-made-simple.md)). A claim is a fork: it doesn't change the workspace, but starts another from it, a workspace of its own that says which
one it came from ([1069](../decisions/1069-a-fork-is-a-workspace-of-its-own.md)), with the
claimant its owner and its files, history, permissions and spaces as their copy has them; their copy leaves the workspace for good,
and everyone else stays where they are unless they choose to join. A computer or a server may hold both. A workspace can also be forked beside itself, by its owner too: a second folder, a copy of the first, is begun as the fork, and nobody leaves anything. People in both pass on to each that the other exists, who made it and when, and nothing more ([1070](../decisions/1070-forks-made-beside-and-known-of.md)). **Duplicate…** makes one, with *Keep everyone’s place in the copy* ticked. At the foot of People, *Separate copies of this workspace* lists those known here, and says who is in those on this device, and opens them; there is nothing there where there are none. A claim of ownership is also said over the page, until dismissed, to everyone who has the workspace open ([1074](../decisions/1074-a-workspaces-separate-copies-shown.md)). **Claim ownership…**, in Workspace settings, is for
anyone with a copy but the owner, still in it (who gives the owner's role to someone else first), and takes them through it in steps: what a claim is (with who owns the workspace and when their
devices were last seen, who else is in it, and any claims made already); whether they are its owner under a new
identity (they **reclaim** it: wherever a permission or space named the owner, it names them) or not (their claim
**contests** the owner's, and is shown so); what comes along (everyone's places, offered back as each joins; sealed
spaces that come along only once one of their readers joins; invite links that stop; servers to add again); and the
workspace's name typed to confirm. The owner's page under People says the same for anyone else (**Lost their
identity?**), and People suggests it where a copy can take part no more. The owner's new identity claims it from the
workspace's folder (**Add a workspace… › Existing folder** offers **Claim ownership…** or **Make a copy…**, a
separate workspace of one's own with the files and history, never syncing). An owner who lost every device, and their
recovery key, has no folder to claim it from: someone in the workspace claims it for them, saying they are not its
owner, then gives it back by **Claimed for Ada?** › **Invite Ada back as its owner…**, in the claim's last step or under
People for as long as the claim is theirs: a link for one person, sent once they are sure who it is, whose holder takes
the places the owner had and the owner's role as they join, the claimant staying an admin
([0862](../decisions/0862-an-owner-who-lost-everything-and-what-comes-back.md)). Those who stayed in the workspace it was claimed from are then
told that the copy is its owner's again, once someone is in both ([1152](../decisions/1152-twenty-more-open-questions-pictures-commented-and-files-opened-elsewhere.md)). The others open an invite link from the
claimant and choose **Move my copy over** (with what the claim says, and *Move your copy over to Ana’s?*), or **Keep both**, which joins the claim into a folder of its own and leaves nothing (not offered where encrypted spaces wait for them to move over: [1075](../decisions/1075-a-claim-joined-beside-the-copy-here.md)). Moved over, their copy is let in there first, and only then leaves
the workspace it was in, so one no one lets in stays where it was ([1065](../decisions/1065-let-in-before-leaving.md)); their
places are given back ([0688](../decisions/0688-a-workspace-founded-again.md)): by the claimant's computer, or by any other
admin there who may give each, as they accept it under People (**Accept…**), admins by the owner. The claimant's People
says who is still in the workspace before, to send links to. Those who stay see each claim under People (and **Ownership claimed** among what waits for them in the window's row), by whom, in
whose place, and who has joined it, until they join one or **Dismiss** it (there or in the list of what waits, for all their devices; it stays in *Separate copies of
this workspace*); several claims are several offers, none of them *the* workspace. A claim stays sealed if the workspace
was: a sealed space opens to its new owner once one of its readers who joins agrees
([0740](../decisions/0740-lost-identity-tidied.md)), and each reader's notice says which of their spaces wait for them. Someone else who lost their identity is invited back by an admin
(**Invite back in their place…** on their page, which then says while the link is unused). Spaces the admin could not change are proposed under People to their maker or the owner, carried over as they
accept (**Accept…**), never by themselves ([0702](../decisions/0702-one-holder-and-devices.md)), and comments and
annotations by the lost identity name it *(now …)* ([0689](../decisions/0689-continuity-carried-further.md)). Admins have
**Invite people…**, at the foot of People, which makes
invite links: a link made is offered two ways, *Send them this link* (**Share…**, **Copy**), and *Or read them these
words*, the same link as four words to read out while both computers have Kuraa open, typed under Add a
workspace… › Invite link
([0171](../decisions/0171-pairing-words.md), [0515](../decisions/0515-invite-words-at-once.md)). Where the link goes
through the workspace's server, its words are made only when
asked for, under **Show the words** ([0850](../decisions/0850-joining-through-the-workspaces-server.md)). The dialog says
no more than that ([0876](../decisions/0876-the-invite-and-move-pages-say-less.md)): where no server holds the workspace
and the words expire unused, it says then that a server gets their computer in from anywhere, and the joiner's dialog,
while it is still looking, says what may keep the two computers from connecting. Once they are typed,
the words give way to *They have the link*, and then to the person's name once they are let in, while their computer
copies the workspace; it copies from whichever device of the workspace let it in, another if that copy stops
([0518](../decisions/0518-a-join-copied-from-another.md)). Its **Links made here** opens the ones this computer made, under Still working, Used,
Expired and Revoked, a link for one person saying whether it was used and by whom, each still working
with **Revoke**; you rename this computer from your own view, and everyone sees it by the
new name, as you wrote it. At the end of Workspace
settings, **Leave this workspace…** takes you out (everyone is told, [0670](../decisions/0670-the-removals-gaps.md); the owner makes someone else owner first, as the button's dialog says to them,
[0484](../decisions/0484-your-name-chosen-where-you-export.md)),
and **Remove this device from this workspace…** stops this computer syncing it (its folder stays, and no
one is told). Another copy of the workspace on this computer is shown *on this computer*, and never
blocked from here, as it signs with the same key. A computer removed from its workspace has **Join again…** beside the
message in People
([0813](../decisions/0813-claimed-on-another-device-joined-by-its-link.md)): the new invite link it is sent goes there, a link
for that workspace alone. It joins into a new folder, which takes the removed copy's place in the list, the old folder
left where it is; a link for the workspace begun again goes on in the same folder, unless this copy was removed, which
joins into a new folder all the same ([0730](../decisions/0730-join-again-from-people.md)). A computer removed from its workspace with no way
back in (blocked, or no one left to invite it) is offered **Claim ownership…**: its copy goes on as a workspace
of its own, you its owner, its files, history, permissions and private folders as they were, and no one in the old one
is told ([0138](../decisions/0138-a-blocked-computer-starts-afresh.md), [0740](../decisions/0740-lost-identity-tidied.md), [0753](../decisions/0753-recovery-made-simple.md)). From the command line, `pnpm host
devices` and `people` list them; `role <person> admin|member`, `remove-person`
and `name` manage them. Paired devices
are git remotes (`kuraa://<device key>`): `git log laptop/main` shows what a device has.

Merges are the same on every device, so work done apart comes together into one history (of two
devices, the one with the lower key makes the merges; work it has not merged after a minute is merged by
the other all the same). A document open on several devices is one
live session there, led by one of them: it alone writes the file,
commits it and brings changes from git into it; the others' copy of the file follows git, and an
edit made outside the app on one of them is committed there and reaches the session through the
leader ([0077](../decisions/0077-one-leader-per-room.md)). The lead stays with one device until it hands it on,
signed, and every device of the session knows which; a leader that writes nothing has it taken from it
([0246](../decisions/0246-the-lead-of-a-session.md), [0617](../decisions/0617-a-lead-handed-on-signed-and-a-hub-closing-stops-its-joins.md)). Commits are signed: each person has a signing key on each
computer, which their identity vouches for, so `git log --show-signature` and the app can say who
wrote what ([0035](../decisions/0035-identities-and-signing-keys.md)), and every device judges each commit by its
signer's permissions (above). Your identity is made as
you say who you are, in the welcome, never from a name merely kept
([0637](../decisions/0637-someone-new-starts-afresh.md)); beneath its **Start writing**, **I already use Kuraa** leads
to the ways in for someone with an identity already, each said plainly: another device of theirs, their recovery key,
a server account, or someone already on this computer
([0854](../decisions/0854-the-welcome-in-two-parts.md)); Settings › **You** says whom you are signed in
as, and on which device ([0433](../decisions/0433-your-devices-and-a-device-removed-comes-back.md)). It
lists **your devices** by name, with when each was last seen, those not used for three months folded under one line
with **Remove…** beside each ([1109](../decisions/1109-ten-more-open-questions-answered.md)); **Add a device…** asks where first
([0435](../decisions/0435-one-add-a-device.md)): for another computer or phone, the new device shows four
words (Sign in from another device, in its welcome or Settings › You) and you type them here, on the device holding
your identity, which says what the device asking is called and, once you say **It’s mine** and confirm it is you
(Touch ID or your password, Face ID, Windows Hello: [0578](../decisions/0578-you-confirm-it-is-you-before-your-identity-signs.md)),
vouches for the new one's key and hands it your settings (**Not mine** signs nothing, and its words still stand); your identity stays where it is
([0454](../decisions/0454-one-place-holds-your-identity.md), [0473](../decisions/0473-the-second-identity-review.md)); for a browser on a server it takes the server's address, makes the server one of
your devices (vouching for the key it keeps for you, never giving it your identity) and gives a link, good once for an
hour, that signs a browser in there with a passkey it makes ([0702](../decisions/0702-one-holder-and-devices.md)). The server is then
one row among your devices (*On field-server · browser on a server · Safari on macOS*), each browser signing in there
within it, and several each with a **Remove…** of their own ([0533](../decisions/0533-a-server-and-its-browsers-one-row.md)).
What a browser is called, and which server it signs in through, your identity signs with its vouch, so every device of
yours lists it the same; a browser approved before that is named so by the device holding your identity when it next
opens Settings › You ([0550](../decisions/0550-a-browser-named-in-its-vouch.md)), unless its key is in the system's key
store, which is read only for something you do (0578). Renamed in Settings › You, your workspaces show the new name
once your identity signs it: **Confirm…** beside *Confirm it is you, and your workspaces show* the new name, or the next thing you do
with your identity. After an update that changes how your devices are sealed to, or after a recovery, the
same device may ask once, *Confirm it is you to finish updating your devices*: it names your own key, to which what is
shared with you is sealed once for all your devices; until you do, the sync light says what waits, and nothing is lost.
Where a server keeps your identity, each device says *Sign in again to finish updating your devices* instead, with
**Sign in again with your passkey…**: the server names the key as you sign in, and never holds it
([1041](../decisions/1041-a-persons-key-and-three-acts.md)). Each of your devices opens a view of its own from its row, as a person does in People: what is
known of it, its signing key's first digits, the browsers signing in through a server, and for this device what it
signed ([0767](../decisions/0767-your-devices-each-a-view.md)). Removing the server signs out every browser there too. **Remove…** in a device's view asks first,
naming it (and plainly, if it was in use within the hour), then revokes its key: it stops syncing all your
workspaces and keeps its copies. A device that joined a workspace more than once, a new copy each time, is listed
there once: its copies sign with its one key, and removing any would remove the device
([1004](../decisions/1004-a-device-listed-once-and-told-it-was-removed.md)). A device removed this way says so in
Settings › You and in each workspace's People (You says so wherever any workspace does, 1004), and **Sign in again** there (words shown there and typed on the device holding your
identity, or your recovery key; where a server keeps your identity, **Sign in again with your passkey…** at that server)
gives it a new key and brings its workspaces back ([0732](../decisions/0732-this-device-added-before-signs-in-again.md)). A device you removed, and that a recovery made on another device before it had heard kept as yours, is in again: its row says *removed on another device before your recovery*, and **Remove…** there removes it again ([1061](../decisions/1061-out-without-a-word-said.md)). What you wrote
on it and it had not sent yet is put back too, on every device ([1005](../decisions/1005-unsent-work-put-back-by-a-device-signed-in-again.md)). Ticking **This device is lost or stolen**, in
red, also closes the invite links it holds, in every workspace it is in. No key is made anew for it: a workspace's secret stays ([1056](../decisions/1056-a-workspaces-secret-that-stays.md)), and so do your own key and your settings key ([1058](../decisions/1058-what-only-fraud-asked-for-taken-out.md)). The
servers it was paired with stay on your list: after a theft, look through **Settings › You › Your servers** for one you do not know. A device that
never held your identity (any but the one keeping it) held only its own key, and removing it is enough; where the lost
device keeps your identity, or may (a copy from before one device kept it), the same dialog recovers your identity at
once, on any device of yours, which then keeps it ([0473](../decisions/0473-the-second-identity-review.md))
([0435](../decisions/0435-one-add-a-device.md)), with the recovery key still on this device or pasted, your
other devices kept unless unticked, and ends with the new recovery key to save. Without the recovery key it
blocks alone, and says plainly that whoever has the device can still act as you. Your identity is a
stable ID whose key can change. Under **Your identity key**, its first line says whose it is and where it is: on
this device (in a file, or only until Kuraa closes, where that is so), on another device of yours, or on a server, under your
account's address ([0772](../decisions/0772-your-identity-says-where-it-is-kept.md)); its key's first digits are in the
(?) beside that line ([0767](../decisions/0767-your-devices-each-a-view.md)). You says under Your
identity, as a warning, that its **recovery key** is on this device only
and that losing the device loses it too, with **Save it…** (the welcome says so as well), until you say it is saved
somewhere safe (then it is removed from the computer, the key store's copy too, and the (?) says you keep it: while it waits it is kept in the
system's key store where the app has one, [0577](../decisions/0577-the-recovery-key-in-the-key-store.md),
[0760](../decisions/0760-the-recovery-key-said-under-your-identity.md)); where it
was made here but is neither here nor said to be saved (lost in a crash), You says so, with **I have it
saved**; and with it
**Recovery options…** recovers your identity on any computer. It opens a dialog asking what happened
([0753](../decisions/0753-recovery-made-simple.md), [0759](../decisions/0759-recovery-options-asked-in-a-dialog.md)),
then does it there: a device lost or stolen (your other devices listed, where **Remove…** blocks it and recovers your
identity in one go); someone else may have your identity (the recovery, below, with your recovery key, the same wherever
it is done: here, signing in on a device removed, or `kuraa person recover`); or lost for good, with no device or
server keeping it and no recovery key (a new identity in its place, below). Recovering what the old key
signs from then on is no one's ([0066](../decisions/0066-permissions-without-a-centre.md)). It first gathers your
identity's log from your workspaces, and refuses a recovery key that was used before (use the one saved after it); it
ends on a key made on that device, never the recovery key you typed, and a new recovery key to save
([0702](../decisions/0702-one-holder-and-devices.md)). On a computer with nothing of yours, the welcome's **I have my
recovery key** does it from the key alone: pasted, it asks your servers, which wait for it at a meeting point made from
it (or the one whose address you give), shows your identity, your servers, your workspaces there and the keys to keep,
and **Recover** recovers it there; your settings and your workspaces then come as on any computer of yours, copied from
those servers, your sealed spaces opened with the key ([0806](../decisions/0806-the-recovery-key-opens-and-finds.md)),
with what your lost devices wrote in them while they were yours, as far as the servers hold it
([0830](../decisions/0830-your-servers-carry-your-settings-sealed.md)).
With no server of yours, an invite link to one of your workspaces from someone in it does the same in *Where to look*:
every device in a workspace waits for each person in it at a meeting place made from the workspace's ID and that
person's recovery key (so a link alone finds no one), and answers the recovery key's holder with their identity and the workspaces there they are in, so you come back as yourself, still in them, with no one
letting you in again; that person's device must be on, with Kuraa open. Only your servers give back your settings
([0828](../decisions/0828-one-recovery-pushed-or-pulled.md)), and what was found says so where none came with it: your
preferences start afresh, and credentials are entered again ([0862](../decisions/0862-an-owner-who-lost-everything-and-what-comes-back.md)).
It lists every key your identity vouched for, with when, ticking
at first every device that counts as yours now, wherever you recover: untick any that is lost or that you do not recognise. Before it does, it lists
the devices the old key removed, none ticked: tick any you did not remove yourself (whoever had the key may have) and
it is yours again. A recovery tells each of your servers at once, so they refuse the old key, and ends with the
credentials your devices share (reMarkable, Zotero, a backup's token, a voice service), each with what to change where
it was made, as the lost device had them too. The device keeping your identity follows a move of it that your workspaces show, as every other
device does, whether or not it made the move itself (one restored from an older backup follows its own later move); if
the move was not yours, recover your identity with your recovery key, which outweighs any move
([0702](../decisions/0702-one-holder-and-devices.md)). A device removed as lost or stolen is said so in its revocation, so every
device of every workspace it was in says its removal there, not only the computer it was removed from. If
the recovery key was used twice (a copy of it stolen), neither recovery counts: your identity is frozen, never taken,
and you go on as a new identity: you claim the workspaces you owned, and an admin of each other invites you back in your old place ([0738](../decisions/0738-a-lost-identity-succeeded.md)). Settings › You's **Recovery options…** leads there when you have neither a device keeping your identity nor its recovery key (*I lost my identity key and my recovery key*, saying first, where your identity works on this device, to make a new one only if someone else may have it): on a device that still has the lost identity, **Sign out and make a new one** signs out of it, keeping it there, and the new identity made then takes your settings, themes and credentials from it; You lists its workspaces, with **Claim ownership…** for each it owned (reclaiming it) and, for the others, which admins to ask to invite you back ([0753](../decisions/0753-recovery-made-simple.md)). Servers are paired again, and devices added again ([0752](../decisions/0752-a-new-identity-made-in-place-of-a-lost-one.md)); if your identity was moved twice from one place (its key in two hands), the move
your recovery key was used after counts, and otherwise neither does, until you recover it
([0702](../decisions/0702-one-holder-and-devices.md)). One device keeps your identity
([0454](../decisions/0454-one-place-holds-your-identity.md)): its row among your devices says *has your identity key*,
and the others say where it is. **Move your identity key…**, under Your identity, is the one way it moves ([0767](../decisions/0767-your-devices-each-a-view.md)): there,
choosing *Another computer or phone of yours*, it takes the four words that **Keep your identity on this
device…** (the same link, on a device not keeping it) shows on another of yours, says what that device is called, and once you say so moves it to a key made
there; the device it leaves goes on as one vouched
for. **Sign in here
as you from another device**, folded beside it, shows this device's words. A device without your identity's key says so where something needs it: that is done on the
device holding it, as its key is never copied or pasted ([0702](../decisions/0702-one-holder-and-devices.md)); there is
no identity line any more, and your recovery key is your backup.
**Or a server keeps it** ([0611](../decisions/0611-server-held-identities.md),
[0643](../decisions/0643-passkeys-not-passwords.md)), where one offers accounts: **Sign in with a server account…** (in
*Sign in here*, and as *Use a server account* in the welcome) takes the server's address and opens its page in your browser, where you approve
with your account's passkey, or make the account (your address proved by a passcode mailed to it, then a passkey made);
the page sends you back to Kuraa, or shows a code to type there. There is no password. The server vouches for each
device you sign in on. Where something needs your
identity's key (removing a device, adding one, a new name), Kuraa asks you to confirm with your passkey on the
server's page, which names the act: the server signs that one act, and never gives the key out. Your passkeys are listed there too: **Add a passkey…** adds one from this device, and a passcode to your address adds one only if you chose that (whoever reads your mail could then act as you).
**Change its address…**, beside the server's name, moves the account to another address of yours, proved by a
passcode, and confirmed with your passkey.
**Move your identity key…**, choosing *An account on a server*, takes one held on this device there (your recovery key stays yours), and
**Keep your identity key on this device instead…** takes it back, to keys only this device has, the account deleted; so
does recovering your identity with your recovery key, where the account kept it. From the command line, `pnpm host
person [create | recovery [saved] | recover <recovery key> [--keep <key>]... | revoke <key>]` (a recovery keeps the keys it suggests, or those given with `--keep`, as Settings › You does, [0753](../decisions/0753-recovery-made-simple.md));
`pnpm host signing-key` prints this computer's signing key, to add to GitHub as a signing key.

**Your settings follow you** ([0205](../decisions/0205-your-settings-kept-in-step.md)): your name,
email and colour, whether your name goes in the files you export, how documents open and the features you hid are kept in a workspace of your own,
`~/.kuraa/you/` beside your identity, shown on no list and synced among your computers as any
workspace is. Each setting is signed by the device of yours that changed it, so a server keeps a copy for your
browser only as one of your devices: a change made in a browser there is signed by the server's key of yours, as on any
device ([0702](../decisions/0702-one-holder-and-devices.md)), and each computer keeps what it took, so the server cannot hide it either
([0673](../decisions/0673-every-setting-said-by-you.md)); update all your computers together, as a change made on one
from before this is not taken by the others. On a computer several people use, each person's identity, keys, settings and
workspaces' histories are in a folder of their own, `~/.kuraa/people/<folder>/`, the first person's too (moved there once
as the app starts), and `~/.kuraa` itself holds only the computer's own: who is kept on it, and what the network keeps
([0705](../decisions/0705-every-person-in-a-folder-of-their-own.md)). `~/.kuraa` is opened by you alone: a host makes it so as it starts, on a Mac and Linux
([0579](../decisions/0579-your-folder-opened-by-you-alone.md)). Adding a device of yours takes them to it. The desktop app and `pnpm
host` keep it, one process at a time; another started meanwhile reads it as that one keeps it, changing nothing, until it
can take it ([0582](../decisions/0582-pnpm-dev-reads-your-settings.md)). `pnpm dev` only ever reads it, so your
workspaces on your other computers are offered there and your settings shown, a change made there staying in that
browser (`KURAA_YOU=on pnpm dev` keeps it, `KURAA_YOU=off` turns it off anywhere), and a page whose host does not keep
it keeps your settings in the browser, as before. Your [personal backups](Personal-backup.md) are kept there too, so they are added only
where it is kept. Some can be kept on one device only, a change made there then staying there: a feature of yours, set otherwise **On this device** on its
page in Settings › Components, or how documents open, in Settings › Editor
([0657](../decisions/0657-a-persons-feature-set-otherwise-on-its-page.md),
[0662](../decisions/0662-formatting-as-you-type-set-otherwise-on-its-page.md)); your email and your workspaces' keys by **Set
differently on this device** beside them, as the pointer is on them ([0241](../decisions/0241-set-differently-on-this-device.md)).

Devices running different versions of kuraa can work together. Each tells the others how it merges
(a version, and the document types that merge on their own); where two differ, only the one with
the lower key makes the merges between them and the other takes them, so their histories never part
(if it has not merged after a minute, the other merges, and the two merges are merged once more).
**Devices** in the menu marks such a device *other version*. Merges read files with every format the
host has.

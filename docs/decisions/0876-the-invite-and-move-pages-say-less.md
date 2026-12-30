---
status: done
area: people
changes: [0078, 0515, 0744, 0753, 0767, 0771, 0850, 0867, 0868]
replaces: [0701]
---
# 0876 · The invite dialog, the identity key's pages, Permissions and Health say less, and what helps when it is needed

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0923](0923-health-said-plainly.md), [0924](0924-every-health-line-said-plainly.md), [0930](0930-fewer-words-everywhere.md), [0953](0953-a-testers-reports-of-20-december.md) and [1106](1106-small-open-items-the-easy-ones.md).
<!-- /made -->

> Asked by the owner (2026-12-17), of the invite dialog with a link made: *"This is waaaay too verbose. The explanatory
> text goes on and on, and noone will read it. Simplify it dramatically. Instead of presenting all this info at once,
> find ways to dish it out through error messages, if and when it is needed."* And of Move your identity key: *"The
> options … don't need explanations about the kinds of verification they'll encounter later. Both options' details
> input also have massive explanations that aren't needed. Chop them down to much less or nothing."*

## What was there

Once a link was made, the invite dialog said, in order: whom a link lets in and to share links only with people you
trust; *To join later: send them this link*; whom it lets in and until when, and where they paste it; where no server
holds the workspace, that their computer has to reach yours directly, which some networks do not allow, and that a
server gets them in from anywhere ([0867](0867-pairing-words-of-your-own-go-through-your-relays.md)), or, with a
server, that the link goes through it and is the surer way ([0850](0850-joining-through-the-workspaces-server.md));
the link; *To join right now: read them these words*; that they type the words under Add a workspace… › Invite link
while both computers have Kuraa open ([0515](0515-invite-words-at-once.md)); the words. Seven paragraphs over two
things to do, each said already by its heading or by the dialog the other person sees.

Move your identity key ([0767](0767-your-devices-as-people.md)) gave each of its two choices a line under its name,
and each choice's form a paragraph: where to find the words on the other device and what this device becomes, or what
the server keeps and that the recovery key takes it back. Add a device…, its twin, the same.

## What is decided

1. **The invite dialog, once a link is made, is a heading and a line for the link, and a heading for the words.**
   *Send them this link*, then *For one person, until …* or *For anyone who has it, with no expiry.*; the link; *Or
   read them these words, while they have Kuraa open*; the words, or **Show the words** where the link goes through a
   server (0850). Whom a link lets in, and to share it with care, is said while the link is chosen, not after. The
   link's heading is the same with or without a server: 0850's *the surer way* goes. *Built.*
2. **What may keep the words from getting through is said when they fail, not before.** Where no server holds the
   workspace and the words expire unused: *If their computer could not reach yours, a server gets them in from
   anywhere: Workspace settings › Add a server….* The joiner's dialog, once it has looked for twenty seconds, says it
   from their side: the computer that made the link needs Kuraa open, and if it is, the network may not let the two
   connect directly, which a server on the workspace gets around. 0867's paragraph in the dialog goes. *Built.*
3. **Move your identity key and Add a device… offer their choices by name alone**: *Another computer or phone of
   yours* and *An account on a server*; *Another computer or phone* and *A browser on a server*. What a choice asks
   for is seen once it is chosen. The form for the words says one line, where the other device shows them; the form
   for a server account asks for the server and nothing else, as its own page then says what it does. *Built.*
4. **A file's Permissions… names its choices by whom they come to.** Asked the same day, of the dialog: *"Too wordy and
   confusing. What the heck does 'As the folder or workspace says' mean? Isn't that just anyone who can read it?"* It
   meant the file has no rule of its own, so whoever its folder's rule, or the workspace's, names may change it; the
   note after it said whom that came to. Now the choice is that: *Everyone in the workspace*, *Everyone who can read
   it*, or *Ada and editors (as chapters/ says)*; a folder's first reading choice the same. The paragraph over the
   reading choices (who gets the file, who keeps what) is said only once fewer than everyone are chosen; the line under
   the changing choices (*Everyone else sees it read only. Folders have permissions too*) goes. *Built.*
5. **Health is shown only while something is wrong, as a warning.** Asked the same day: *"Don't show 'Health' unless
   there's an issue, and if there is make it more prominent as a warning."* [0744](0744-a-workspaces-health-in-settings-workspace.md)'s
   all-well line (*All well · 0 of 4 devices connected · 429 versions · whole history kept on …*) goes: devices and
   versions are said in How it is kept already, and where the whole history is kept ([0771](0771-one-whole-copy-not-warned-of.md))
   is said there now too. With something wrong, or a change to the workspace itself made from a server
   ([0870](0870-a-server-you-sign-in-to-is-trusted-as-your-device.md)), the part is shown in the warn colours, marked ⚠,
   with its lines; what carried the workspace to this version ([0754](0754-transitions-marked-to-go.md)) is said with
   it, and otherwise not at all. *Built.*
6. **Permissions' reading part is a box and a line.** Asked the same day: *"This box is too cluttered and cramped. 'I
   read everything, as owner' can just be 'Owner can read everything'. Move the switch to sealed refs down to the bottom
   section with other big commands. It shouldn't be in permissions, which is already too complicated."* The owner's box
   is *Owner can read everything*; what sealing means ([0073](0073-encrypted-spaces.md), step 5) is in its tip, not a
   paragraph over it, and said in a line only while the workspace is not yet sealed. **Switch to sealed refs
   (experimental)…** ([0868](0868-sealed-packs-on-refs-of-their-own.md)) is at the foot of Workspace settings, with
   Send a copy… and Claim ownership…, and the line saying it was switched there too. *Built.*
7. **Changes that did not count are Health's.** Asked the same day, of the tile: *"This is bizarre and confusing … Get
   rid of this section and move any needed functionality elsewhere."* Each refused change ([0078](0078-policy-clashes.md),
   [0504](0504-policy-settled-on-autobase.md)) is a line in Health, failing, with **Make it again** for whoever may:
   something wrong, shown while it is, as the rest of Health is. The tile, and its explanation of the order, go.
   *Built.*
8. **Send a copy… goes, and Claim ownership… is not offered to the owner.** Asked the same day: *"Why is there a
   'claim ownership' button when I'm already owner? Why is there a 'send workspace' button? That seems like something
   that should be done in export or via the operating system."* [0701](0701-send-a-copy.md) made the zip when the
   folder still held the history and the device's key; since [0700](0700-a-workspaces-history-beside-its-folder.md) it
   holds neither, and what the button's zip still left out, the files of private spaces the person reads, made it a
   copy unlike the folder they see: *"it produces a zip that is different from what the user might expect"*. A zip of
   the folder, made as any folder's, is the copy now: the button, its route (`GET /api/workspace/copy`) and its
   confirmation go. [0753](0753-recovery-made-simple.md) offered Claim ownership… to anyone, always; the owner has
   nothing to claim, and a workspace waiting to begin again offers them Claim ownership… in People already
   ([0738](0738-lost-identity-succeeded.md)), so it is offered to everyone but the owner. *Built.*

## Why

A dialog that says everything at once is read by no one, and the one line that matters at the moment of need is lost
among the others. Each thing the dialog said is still said, once, where it is needed: by the heading, by the words'
state, by the joiner's dialog while it waits, or by the server's own page. The one piece that was only there, the
network's part in a first connection, is now where a person meets it: when the words expire, and while a join looks.

## Not decided

- **Whether the joiner's dialog should know the link names no server**, and say the network's part only then. The host
  decodes the link, so it could; for now the line is said whenever looking takes a while.
  *Done in [1106](1106-small-open-items-the-easy-ones.md).*

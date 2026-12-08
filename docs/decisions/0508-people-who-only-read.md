# 0508 · People who only read, from a group and the Default permission

**Status: asked for by the owner (2026-12-08); built.** Interprets [0066](0066-permissions-without-a-centre.md)
and [0069](0069-permissions-on-files-and-folders.md) (groups, invite links into a group, who may change a path) for
the invite dialog and Workspace settings › Permissions. The policy's rules are unchanged: no rules version, no
`PROTOCOL` change.

The owner, of the invite dialog: *"I'd like to make it possible here to add people with full privileges vs adding
people with only read privileges."* Offered either a `reader` role in the policy or an ordinary group and rule, the
owner chose the group: *"Option A feels a lot safer to me. If there's a glitch, people drop down to read only."* And:
*"Create a nice, clear, simple interface for this within the permissions settings as well."*

## What it is

- **Who can change things: everyone, or the people chosen.** Behind "chosen" is an ordinary group and the whole
  workspace's permission (the Default, path `""`) saying it may be changed by `group:<it>` and `admins`. Every
  device judges them as any group and rule (`mayWrite`); nothing in the policy knows they mean anything.
- **The app knows it by its shape** (`peers/changers.ts`): a Default permission naming exactly one group and the
  admins is *chosen*; none is *everyone*; any other is *set*, shown as the permission it is, with neither switch nor
  link touching it. A rule an admin made by hand in that shape reads the same, and means the same.
- **The group is `can-change`**, a name no one is likely to want for a group of their own (not `editors`), or
  `can-change-2` and on where a group of that name has people in it; an empty one, emptied when everyone could change
  it again, is used again. It is never shown by its name: People, Permissions, the editor's line and the file list
  say *whoever can change the workspace*, or show the people ticked. Not an `_` prefix reserved for such groups: group
  names have no `_` (`groupName`), and allowing one would be a rules change, refused by devices on today's rules.
- **Choosing changes no one's say.** Everyone in the workspace is put in the group, and only then does the Default
  permission name it, so no one is read only for a moment. Who joins after reads only, unless their link puts them
  in the group; an admin unticks or ticks people (`grant`, `revoke` in the group). Everyone again: the permission
  goes, then the group is emptied.
- **Failing to read only.** Whoever is not in the group cannot change the workspace: a link made before the choice
  (it puts its holder in the workspace alone; its grant is signed and names its group), anyone added another way,
  a grant lost to a clash (0078). The dialog says so before the first link for someone who only reads, and so does
  the switch.
- **Admins always can change things**: the permission names them. A link making an admin is never one for someone
  who only reads, and an admin is not unticked (made a member first). An admin made a member is put in the group, as
  they could change things until then.
- **Someone who only reads still comments**, in files of their own (0082: a person's own files are theirs, whatever
  the rules say), and suggests nothing (0072). What they change is kept out on every other device and listed as *not
  kept*, as for any rule.

## Where it is

- **The invite dialog**: *What they can do*, **Read and change** or **Only read**, beside *Who it is for*; the admin
  checkbox only with the first. The first link for someone who only reads, where everyone could change everything,
  asks first. Where the Default permission is *set*, the dialog says where it is set, with no choice.
- **Settings › Workspace › Permissions**, first: **Who can change things**, **Everyone** or **Only people you
  choose** (each asked first), and with the second each person ticked *Can change* or not (*Reads only*); admins
  ticked and fixed. Everyone sees it; admins change it. The group is not listed under Groups, and the Default row
  says *Changed by the people chosen above, and admins*.
- **Above each document**, for someone who only reads: *You can read this workspace, and comment, but not change
  it. Ask Ada if you should* (the admins, the owner first), in place of the rule's names. The Default permission
  naming the people chosen marks no file in the file list.
- Host: `Peers.setChangers`, `setChanges`, `inviteLink({ changes })`; `POST /api/peers/changers`,
  `POST /api/peers/people/<id>/changes`, `changes` on `POST /api/peers/links`; `PeopleInfo.changers`,
  `changersGroup` and each person's `changes`; `FileAccess.onlyReading`.

## Not yet

- The command line's `invite` has no `--read-only`: `rule` and `group` there do it by hand.
- A person's own view (People) does not say whether they change things; Permissions does.
- Someone who only reads is still offered ＋ (a new document), dropping and pasting files: what they make is kept out
  on every other device, as for any rule naming fewer than everyone. Offering them only where one may make a file
  is for every rule, not this one alone.

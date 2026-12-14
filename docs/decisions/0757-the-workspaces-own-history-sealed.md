---
status: proposed
area: people
changes: [0073, 0099, 0112]
---
# 0757 · The workspace's own history sealed: servers that are no one's device read nothing but the policy

[0073](0073-encrypted-spaces.md)'s last step, its step 8, written out before it is built, as
[0743](0743-the-keys-in-a-signer-of-their-own.md) was for its step 4d. Steps 1 to 7 sealed every **space** where it
leaves its readers. The workspace's **own history**, its branches (`refs/heads/*`), is still sent in plain to every
device in it, servers too. So a server that is no one's device reads every file not in a space, merges the
workspace's work, publishes it, serves it over git, and lets a server device copy it. Until this step, *"Kept sealed
on* server*: it knows who is in the workspace, never what is in it"* is not true, and the server page and Permissions
say less (corrected with step 6).

## What it decides

1. **The workspace's own history is a space whose audience is everyone in it**, sealed as any space is:
   - **Its id** is made from the workspace's (a hash with a label of its own, 32 hex digits, the shape a space's id
     has), so every device knows it without a record, and nothing is added to the policy. Made by one exported
     function, which 0756 uses for what it calls the workspace's own history (`''`).
   - **Its readers** are every person in the workspace (`Policy.persons`: no server). Its keys are epochs and lockboxes,
     sealed to every member's devices and backup keys, X-Wing where named
     ([0755](0755-sealed-to-devices-against-a-quantum-computer.md)). A new epoch before the next sealing whenever a
     member, or a member's device, is taken out.
   - **Its packs** carry `refs/heads/*`, in a pack log for each member's device, carried as a space's are: by servers
     and full-history computers (0073, *Decided* 16). Members keep plain git among themselves, as readers of a space do.
   - **A first pack need not be a snapshot.** Today a device's first pack for a space holds its whole history, and a
     device with no snapshot starts no log (`SealedPacks.pack`). A device of current content, which keeps only what it
     needs (0073, *Decided* 16; 0756, large files, on a branch of its own, lets go
     of past versions), could then never send its changes in a space it never wrote to, the everyone-space included.
     So a first pack may build on commits another log's snapshot holds (`builds` naming them), and a reader new to a
     space starts from another log's snapshot. *Asked by the thread of 0756.*
2. **A server that is no one's device carries it and reads none of it.** In a sealed workspace `Policy.mayRead(server,
   null)` is false: its branches are hidden from it as a space's are (`hiddenRefs`), it is sent no `heads`, and it takes
   none in. It carries the everyone-space's logs, settles the policy, admits by links and checks what it carries, as
   now (0073, *Decided* 3, 4).
   - **It merges nothing.** 0099 and 0112 had a server make the merge whenever one side was a server, so members never
     online at once took one history from it. In a sealed workspace a server merges nothing (`takesMergesOf`); members'
     devices merge as people's do now, the lower key making a merge of work done apart. What a server did, a member's
     computer does when it next meets the other's packs.
   - **Its plain copy goes.** A server's copy of a sealed workspace's branches, from before, is let go of as it starts
     with this step: a carry ([0754](0754-transitions-marked-to-go.md), `carries/`), said in its log.
   - **What it served from that copy it no longer serves**, but as a person's device, while that person is there (0073,
     *What a carrier cannot do*): browser sessions, publishing (`publications.ts`), work run or rendered (0368), live rooms
     of the workspace's documents (0073 step 7: they follow `mayRead`), and git over HTTP (`/git`).
3. **A server device's copy is made from what it can open**, not from the server's plain copy, which is gone: from the
   everyone-space's logs and its person's spaces, opened with its person's key while they are there, as its copy is
   now rebuilt after being sealed (0073 step 4b). Today it is copied from the server's (`copyFromDevice`).
4. **Joining while no member is online.** A server still admits by a link, but only a member's device can seal the
   everyone-space's key for the newcomer, so the newcomer sees nothing until one comes online. A server device whose
   person made the link seals for the newcomer while its person is there, as that person's word.
5. **By protocol, not a marker of its own.** Every sealed workspace (0073, *Decided* 15) is sealed so from this step:
   SEALED_PROTOCOL rises, so no device that would send its branches in plain to a server is synced with there. The
   owner is asked nothing again. A minor release (0.31), as 0.30 was for step 5.

## What is left as it was

- **The policy and its records** stay readable by servers (0073, *Decided* 4): who is in the workspace, their names and
  devices, groups and audiences. Nothing here seals them.
- **Members keep their copies plain** on their own devices, and sync plain among themselves, as readers of any space do.
- **The link stays X25519** (0755, *What it does not do*).

## Lost

- **A server's merges.** Work done apart by members never online at once is joined later: when the device with the
  lower key next takes the other's packs, from a carrier. Until then each sees the other's work only once it is merged.
- **What a server did alone** for a workspace (publishing on its own, serving browsers of people who made it no device,
  git over HTTP, a copy to start a server device from) waits for a person whose device it is (0073, *Lost*).
- **A newcomer joining while every member is away** waits for one (unless the link carries the key: *Not decided*, 3).

## Steps

1. **The everyone-space's keys and packs**, inert until step 2: its id; epochs and lockboxes for every member's devices
   (`spaceKeyring.ts`, with `audienceReaders` of the everyone-space being `persons()`); its packs of `refs/heads/*`
   (`sealedPacks.ts`, now only `refs/spaces/<id>/heads/`); first packs that build on another log's snapshot (where 0756
   has a device that let versions go write no snapshot of its own, which this keeps: whichever merges second takes
   this rule in `SealedPacks.pack`).
2. **Servers carriers of it**: `mayRead(server, null)` false in a sealed workspace; no merges by servers there; the
   server's plain copy let go of (a carry); SEALED_PROTOCOL raised.
3. **What a server served**, only as a person's device: a server device's copy made from the logs; browsers,
   publishing, work, `/git` and rooms refused to a server that is no one's device in a sealed workspace.
4. **Backups and shelves**, as decided below (*Not decided*, 1 and 2).
5. **Said**: the server page and Permissions say *it knows who is in the workspace, never what is in it* once it holds;
   the wiki (*Servers*, *Keys and codes*, *Backups*); 0073's step 8 marked built.

Then, a record of its own: the way before sealing taken away (0073, *Decided* 15), once the owner's own workspaces are
all sealed.

## Not decided

1. **Personal backups.** They are pushed every branch in plain (`backups.ts`), spaces only sealed (0073 step 4c). A
   backup's site (GitHub, say) is a server no one made a device. *Recommended:* the everyone-space's logs there, as a
   space's are (`refs/kuraa/packs/…`), and no plain branches: sealing is universal (0073, *Decided* 5). The cost: a
   backup can no longer be read on its site, only brought back by Kuraa.
2. **Devices' data shelves** (`refs/kuraa/data/…`: each device's newest state for each component, sent to every device,
   servers too, in plain). *Recommended:* carried in the everyone-space's packs, sealed, so they still pass between
   devices never online at once. The other way, not sending them to servers at all, is simpler, and loses that.
3. **The key in the link.** 0073 offered that the link's maker put the current epoch's key in the part of the link no
   server receives (its fragment), so a newcomer reads at once, whoever is online. *Recommended:* yes, for the
   everyone-space only (a link grants reading the workspace anyway; a space's readers still seal for the newcomer), and
   a new epoch once the link is used or lapses.
4. **The partial clones thread's refinements** (0756), for its record, not this one: places in the everyone-space's
   logs for past versions let go of; carriers never trimming a log below a device's places; and what a device let go
   of fetched back before it stops reading a space. (Which devices keep full history needs no word of its own: an
   asker tries servers, then every other device linked, and one that keeps current content refuses; built on 0756's
   branch.)

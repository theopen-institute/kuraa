---
status: done
area: people
changes: [0078, 0504, 0744, 0754, 0876]
---
# 0923 · Health said plainly

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0924](0924-every-health-line-said-plainly.md) and [0934](0934-a-testers-seventh-round.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-19), from Health as it showed on one of their workspaces; built.** *"These
'health' messages are completely incoherent. They need to say more clearly what's going on."* The tile read:

- *This-gavagai joined by an invite link to change it: it did not count, as this-gavagai could not make it at that
  point, after the changes before it*
- *Mateo joined by an invite link to change it: it did not count, as no one in the workspace had let them in by the
  link* [Make it again]
- *kuraa.theopen.institute runs an older Kuraa: the two do not sync until it is updated.*
- and beneath, quietly, a paragraph on what was brought up to this version (*pinned to the fresh start its devices
  followed, which is its genesis now, not the old genesis before it; …*).

## Decided

1. **A change that did not count says what was tried, that it didn't go through, and why, in plain words.**
   "*<Who> <what they tried>, but it didn't go through: <why>.*" A join by a link that lets its people change things
   (0729) is said by what it gives (*used an invite link that lets them change things*), not as a joining of a group
   no one sees; that group is said as *those who can change things* wherever it comes up. Each reason is said again in
   plainer words (*no device already in the workspace had accepted the link from them*). A person's name is never
   capitalised as the sentence's first word (only *you* and *someone* are), and a person whose name is not known here
   is *someone*, not the first digits of their key. *Built* (clashes.ts).
2. **A join to a group not made yet is said as such.** The one order refused it as `other`, said as *could not make it
   at that point*; it is now `noGroup`, *it arrived before the workspace had its list of who can change things*
   (another group: *before <group> existed*), and whoever may can make it again, as the grant it is made again as.
   *Built* (judging.ts, policy.ts).
3. **The button says what it does.** A join is made again as a grant of its place (0078), so its button says so:
   *Let Mateo change things*, *Let Mateo in*, *Put Mateo in <group>*. Any other change keeps *Make it again*. *Built*
   (`redoWords`, WorkspaceHealth.vue).
4. **A server behind on Kuraa is said as the server, and whose it is to update.** *The server <name> runs an older
   version of Kuraa, so this device can't sync with it until whoever runs the server updates it.* A device's line says
   the same way where it is to be updated (*there*, or *here*). *Built* (syncTrouble.ts).
5. **What carried the workspace to this version is no longer said in Health.** Health is for what is wrong (0876);
   that line said what had gone right, in the carries' own terms. What could not carry it is still said, as *Kuraa
   couldn't finish updating this workspace for this version: <what> (<why>)*, and each carry's `what` is said as what
   it does (*sealing it, so each file can be read only by those it is shared with*). *Built* (workspaceHealth.ts,
   carries).

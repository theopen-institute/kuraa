---
status: done
area: process
---
# 0707 · Kuraa under the GNU AGPL, with a permission for app stores

**Status: asked for by the owner (2026-12-13); done.** The owner had said (2026-12-07) that Kuraa would be licensed under
the AGPL; the repository was public with no licence at all, so no one else could lawfully use or build on it. Asked
whether the AGPL was right, then whether components should be too: *"For now, I'd like all components to also be
AGPL"*; and, of a licence, a contributing clause and an allowance for app stores: *"yes, add the license and
contributing clause, also the app store distribution allowance"*. The copyright holder named: Peter Graif.

## The decision

1. **The GNU AGPL, version 3 or any later version**, for all of Kuraa: [LICENSE](../../LICENSE) the Free Software
   Foundation's text as it is; each package's `license` (and the Tauri crates') `AGPL-3.0-or-later`. Kuraa is used
   over a network (hubs, servers, browsers signed in), and the AGPL is the licence that asks whoever runs a changed Kuraa
   for others to offer them its source (its section 13); the GPL would not. Every library Kuraa ships was checked: all
   are MIT, Apache-2.0, ISC, BSD or alike, and the three offered under a choice (dompurify, elkjs, node-forge) each
   offer one the AGPL takes. The programs it carries or fetches (pandoc, DAGitty: GPL-2.0-or-later; libgit2: GPL-2.0
   with its linking exception) are as before.
2. **Components too, for now.** The kits are under the same licence, with no exception for what is built on them: a
   component made for Kuraa is meant to be AGPL. An exception letting components carry other licences can be added
   later, for the owner's own code at any time; a licence once given more freely cannot be taken back from those who
   have it (and 0434's old majors, served for good, would keep a permissive kit's old version in use), so the narrower
   start keeps both ways open.
3. **A permission for app stores** (the AGPL's section 7), in [LICENSING.md](../../LICENSING.md): conveying Kuraa
   through an app store whose terms, usage rules or signing restrict what recipients may do is allowed, those
   restrictions not counting as further restrictions (section 10) nor the store's keys as Installation Information
   (section 6), so long as the whole Corresponding Source is offered as section 6 says. Kuraa ships on iOS (TestFlight,
   0291; Kuraa Notes, 0601), whose terms the Free Software Foundation holds incompatible with GPL-family licences; the
   copyright holder may publish his own code there regardless, but not others' without their leave. Granted to
   everyone, as such permissions usually are; whoever conveys a changed Kuraa may remove it, as section 7 allows.
4. **Contributions** ([CONTRIBUTING.md](../../CONTRIBUTING.md)): under the same licence and permission, the
   contributor keeping their copyright; giving the maintainer leave to offer their contribution under further
   permissions of section 7's kind (a component exception, say), which only ever allow more; and theirs to give. No
   copyright assignment, and no sign-off in commits.

## Not decided

- **The wording, by a lawyer.** The permission and the contributing terms are written as plainly as they can be, not
  checked by one; so is whether code written by Claude, under the owner's direction, is covered by copyright as a
  person's would be (in the United States, work with no human author is not), which bears on how far any licence of it
  holds.

## Later

- **Source offered from the app.** Section 13 asks it of a *changed* Kuraa run for others; Kuraa's own servers need
  not, but a link to the source in Settings (beside the acknowledgments, 0267) and on a server's pages would say it
  plainly to anyone using one. *Done in [0963](0963-looking-for-updates-turned-off-and-the-source-linked.md).*
- **Windows signing** by SignPath Foundation's free programme for open-source projects, which this licence makes
  Kuraa eligible for (0140's open item).

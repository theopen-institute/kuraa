---
status: done
area: servers
changes: [0442]
---
# 0718 · A server added to several workspaces at once

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1002](1002-a-testers-reports-of-21-december.md).
<!-- /made -->

> Amends [0442](0442-your-servers-take-your-new-workspaces.md): a server of yours, handed a workspace one at a time from that workspace's
> People, may be handed several from its own view.

**Status: asked for by the owner (2026-12-13), from the tester's second round
([0714](0714-a-testers-second-round.md)); built, tried in a test.** The report: *need a way to add a server in the
server settings and to all workspaces at once.* A server was added to a workspace from that workspace's settings
(People › Add a server…), or ticked as a new workspace was made: a server paired after the workspaces were made had
to be added to each, one by one, from each.

## Decided

1. **Its workspaces in its own view.** Settings › You › Your servers › a server: under *Workspaces*, each of this
   device's workspaces with a box. Ticked and greyed, those it holds (taken out of one, as before, under Workspace
   settings › People). Greyed, saying why, those you may not add it to: only a workspace's owner adds a server
   ([0099](0099-servers.md)), named where known; or it is not open on this device. A workspace that syncs
   with no one yet is yours to add it to, and syncs from then on, as one made with it ticked does.
2. **Add to the ticked.** *Add to N workspaces* hands it each ticked in turn, as Add a server… does one: an invite link
   made there, handed to the server, which joins by it. One refused stops none, and says why; one handed stays ticked,
   saying it joins once the server is reached, until the server is in it.
3. Shown for a server you have a role on (its owner or an admin): one that only keeps your identity
   ([0697](0697-a-server-keeps-its-accounts-workspaces.md)) is handed every workspace you own already.

## Tried

- A test: a workspace listed for a server as yours to add it to, then held (`your-servers.test.ts`).

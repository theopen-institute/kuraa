---
status: done
area: people
changes: [0433, 0066]
---
# 1005 · Unsent work put back by a device signed in again

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1084](1084-changes-not-kept-said-wherever-you-are.md).
<!-- /made -->

> Changes [0433](0433-your-devices-and-a-device-removed-comes-back.md) (what a device signed in again brings back) and
> [0066](0066-permissions-without-a-centre.md) (what becomes of a change a cutoff refuses, on the device that made it).

**Status: done.** On 21 December the owner's iPhone was removed by mistake and signed in again
([1004](1004-a-device-listed-once-and-told-it-was-removed.md)). Eight documents and nine pictures it had made that
morning, not yet sent, went from its folder and never reached the others. Each merge had refused them: signed by the
key just revoked, and not among the commits its revocation named. The merge said so in its message (`Kuraa-Refused`),
and nobody else did: a refused change is listed in its file's history, and a file never taken in has none.

Refusing them is right of the key, which may be in someone else's hands. It is wrong of the device, once its person has
signed in on it again.

Decided:

1. **The device puts its own work back.** As a workspace starts to sync, a device notes the key it signs with
   (`returned.json`, in the repository's `kuraa/`); where it is another than last time, it notes where its branches and
   spaces were too. Once a merge has left out work of the old key's that it held then, it makes those changes again as
   one commit, on what the merge's two sides shared, signed with its key now, and brings it in as any work is: merged
   with what the others changed meanwhile, and judged by the rules (`ReturnedWork`). Once for each branch: what is
   deleted after stays deleted. *Built.*
2. **Nothing more is taken from the old key.** What the others ask of a commit is as it was. Only commits the device
   held as it was signed in again are put back, never what a copy of the key signed elsewhere, nor what another person's
   key signed on the same device. *Built.*

## Later

- A device removed as lost or stolen (0916) joins again as a new copy: work it had not sent stays in the copy before,
  and is not brought over.
  *Settled by [1056](1056-a-workspaces-secret-that-stays.md): a device removed as lost is as any other, and its
  unsent work is put back.*
- Work refused for another reason, in a file never taken in, is still said nowhere in the app.
  *Done in [1084](1084-changes-not-kept-said-wherever-you-are.md).*

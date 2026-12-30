---
status: done
area: people
changes: [0433, 0138]
---
# 1004 · A device listed once, and told it was removed

> Changes [0433](0433-your-devices-and-a-device-removed-comes-back.md) (Settings › You says a device was removed as its
> workspaces do) and [0138](0138-a-blocked-computer-starts-afresh.md) (a device's earlier copies listed with it).

**Status: done.** On 21 December the owner's iPhone was removed by mistake, and could not come back:

- **Five "iPhone"s.** The phone had joined App Testing afresh four times in a week, each a new copy with a device key of
  its own; the copies before stayed in the workspace's records, and People › Peter Graif listed each as a device. All
  five signed with the phone's one key. Removing one, as a duplicate, revoked that key: the phone in use was removed
  from every workspace. The dialog asks plainly where a device was in use within the hour, but the copy removed had
  last been seen days before, so it did not.
- **"Sign in again…" led nowhere.** App Testing's People said the phone was removed and sent it to Settings › You,
  which said nothing of it: no note, no Show words, nothing to sign in again with. You judges by this device's key
  among those its workspaces say are cut; People, by the workspace's word that this device is out because its own
  person revoked its key. On the phone the first found nothing while the second did. Why is not known: a workspace
  that could not say what it knows of your keys was taken, silently, for one that knew nothing.

Decided:

1. **One entry for each device.** A person's copies that sign with one key are one device in a workspace's list of
   devices (`deviceCopies.ts`, `oneEachDevice`): the copy connected, else the one seen last, else the one made last,
   with when any of them was last seen and synced. Removing it removes the device, as before, and the dialog's "It was
   in use … Is it really gone?" now counts every copy. This computer's own copies stay listed apart (0138), as do
   servers'. *Built.*
2. **You says removed where a workspace does.** A device is removed, as Settings › You has it (`PersonInfo.removed`),
   also where any workspace here says it is out only because its own person revoked its key and may come back
   (`PersonScope.removedHere`, each workspace's `mayComeBack`): the same word People's "Sign in again…" is shown on,
   so that button always reaches a way back. Signing in again by your account takes the same reading. *Built.*
3. **Said when a workspace cannot say.** A workspace whose keys or standing cannot be read is said in the log
   ("your keys, as a workspace knows them, not read: …"), not taken for one that knows nothing. *Built.*
4. **A device whose joining link is of an old form still says who it is.** The Mac had synced App Testing with no one
   since it was updated to 0.36.0 that morning, which no longer reads a link written as text (0761's transition,
   dropped): it had joined by one in November, kept the link, and showed it in every hello to a device it knows, so
   each hello failed as it was made. The others were online to it, and it to none of them. A kept link that cannot be
   read is now not shown (`Hellos.linkToShow`); the device's records show that it is in. *Built.*
5. **A device signed in again makes its sealed refs whole.** Signed in again, the iPhone went on writing onto its chain
   of sealed refs ([0868](0868-sealed-packs-on-refs-of-their-own.md)), which its removed key had begun; the others take a chain only where every commit new to
   them is signed by its device's key now, so the Mac refused all of it, over and over. A device whose chain begins with
   a commit by another key than its own now writes it whole at once, by its key now, though nothing in the space moved
   (`SealedRefs.append`), as its pack log already went to a new one (0859). What the others ask of a chain is as it was:
   nothing a removed key signed is taken. *Built.*

## Later

- Why the iPhone's You found no key of its cut, when its workspaces said it was out: the log line of step 3 should say,
  the next time.
- Copies left behind by joining again could go from the records themselves, not only from the list: a copy deleted on
  its device could say so as it goes.
  *Settled by [1040](1040-joining-leaving-and-coming-back-on-one-set-of-rules.md): joining again makes no new copy.*

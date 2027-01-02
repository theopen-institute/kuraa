---
status: done
area: run
changes: [0058, 0062, 0319, 0973]
---
# 0978 · Whose device on a shelf: a clearing counts where its person may change, a run shown as by them

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md).
<!-- /made -->

> Settles the item [0973](0973-the-rest-of-the-audit-closed.md) left open about shared run outputs. Changes whose
> clearing of another device's outputs counts ([0058](0058-shared-outputs.md), [0062](0062-outputs-as-they-happen.md)),
> and adds to what a component's shelf says ([0319](0319-device-data.md)).

**Status: decided by the owner (2026-12-20), after the security audit of that day; built.**

## What was wrong

Any device of the workspace could make every other device forget its run outputs, for any document, whatever its
person's rights to that document: a device's clearings (its `hidden.json` on the code component's shelf, and what it
sends as it happens) were taken from anyone. And a run of another device was shown as by whatever name it said, beside
the true device's name. Outputs are a cache the next run makes again, so little was at stake; but nothing weighed
whose device it was.

## What is decided

1. **A shelf says whose a device is: `DeviceDataShelf.whose(device, paths?)`** (`kuraa.host` 6.6). For a device's key
   (as a published data's `key` or a message's `from` names it) it gives the person, as the workspace's records know
   the device's key, never as anything the device published says (`person`, their identity ID, and `name`), and of the
   `paths` asked, those that person may change (`mayChange`), by the workspace's permissions as every device's gate
   judges a commit (the gate's `mayChange`, the path's space given). Null where the device is no one's the workspace
   knows (a server that is no one's), or while nothing is shared. The peer layer answers it (`DataChannel.whose`,
   `identity.personOf` and the policy), the host's shelves pass it on. *Built.*
2. **Another device's clearing counts only where its person may change the document.** The code component weighs each
   device's cleared runs by their documents: a run another device made is hidden here, and a run of this device's is
   forgotten, only where the device that cleared it is a person's who may change that run's document. A clearing of a
   run not known here yet is weighed again once the run comes. A person's own clearing on their own device hides what
   it hides there, as before; it reaches the others only where they may change the document. *Built.*
3. **A run of another device is shown as by that device's person**, as the workspace knows them, not by the name it
   published; in the colour it came with. Where the device is no one's known, by the device's name. *Built.*

The code component requires `kuraa.host` 6.6.

## Later

- A run made on a device for another person (asked of another device, or a server's that runs for others) is shown as
  by the device's person, or by the server's name, no longer by the person who asked. Saying who asked would need the
  asking proved by the device that ran it. *Done in [1159](1159-twenty-more-open-questions-books-fonts-and-an-index.md), on that device's word.*
- Which clearings count is weighed again as outputs come; a change of permissions alone is seen at the next one.
  *Known limit.*

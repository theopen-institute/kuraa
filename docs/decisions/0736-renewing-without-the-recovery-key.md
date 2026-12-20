---
status: done
area: people
changes: [0702]
---
# 0736 · Not renewing an identity without its recovery key

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0738](0738-a-lost-identity-succeeded.md) and [0979](0979-transitions-due-at-0-36-dropped.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-13); built.** It adds a way out of 0702's ask to renew an identity once
(*The break*, d, third part).

The owner asked what someone without their recovery key can do about *Renew…*, and then what that means for a
workspace with one person in it.

## What was there

An identity made before its log named a backup key is asked once, in Settings › You, to renew itself by recovering
with the recovery key. Renewing needs that key: only a recovery's rotation can name the backup key. Someone without
the key had no answer to give, so the notice stayed there for good.

## What is decided

- **I don't have it**, beside **Renew…**, stops the ask on this device. It is kept beside the identity
  (`renew-declined.json`), for the recovery key it was said of, so a later recovery, which names the backup key
  anyway, makes it moot. The identity works as before: nothing uses the backup key until sealed spaces (0073) do.
- **What that means is said once, as it is chosen.** Without the recovery key, the identity can't be taken back if
  the device holding it is lost: its person's other devices go on as them, and none can be added. A server keeping
  the identity (0611) lets them sign in with their passkey on any device.
- **Workspaces owned alone are named.** Where the identity owns a workspace with no one else in it, the message names
  it: no one could give a lost identity's place there to a new one, as 0686 needs an admin and 0688 a member other
  than the owner. A host on its own names none.

---
status: done
area: people
---
# 0579 · Your folder opened by you alone

Adds to [0454](0454-one-place-holds-your-identity.md) (where your keys are kept).

**Status: built.**

> Asked for by the owner (2026-12-09), after a review of the key store and your sealed settings: *"go ahead with all
> four"*, the fourth being `~/.kuraa` closed to everyone but its owner.

`~/.kuraa` keeps a person's keys and settings: the keys themselves in files readable by their owner alone (`0600`), but
the folder, and folders in it (`you/`, the settings' store, its `settings.json`), at the system's default, `0755` and
`0644`, so that another user of the computer could list it and read what is not a key. What is in the store that
matters is sealed ([0206](0206-credentials-and-the-version-timing.md), 0454), and the folders of the device's other
people were already their own (`people/<folder>`, `0700`, [0479](0479-several-people-signed-in-at-once.md)). Closing the folder
itself costs nothing and leaves nothing for another account to read.

- **As a host starts**, its person's folder (`~/.kuraa`, the folder of `person.json`) is made `0700`, or made so where it
  is not there yet (`keepToOwner`, files.ts). What is in it keeps its own mode: no one can reach it through the folder.
- **A Mac and Linux.** Windows keeps a person's profile to them already.
- **Not a folder development names** (`KURAA_PERSON`, the tests'), nor a link, nor a folder another user owns: those are
  left as they are. Where it cannot be changed, the host says so in its log and goes on.
- **Servers** keep their data in `~/.kuraa/server-data` by default: closed with it.

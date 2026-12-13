---
status: done
area: people
changes: [0479]
---
# 0715 · The computer's login is the boundary between people on it

**Status: decided by the owner (2026-12-13), from the identity review's item 5.1; said in the wiki.** Nothing is built:
this says where Kuraa's protection between people ends, so that no one counts on more.

## Where it stood

Several people can be kept on one computer, each signed in in a window of their own
([0479](0479-several-people-signed-in-at-once.md)), each with a folder of their own (`~/.kuraa/people/<folder>/`,
[0705](0705-every-person-in-a-folder-of-their-own.md)) and items of their own in the system's key store, named after
that folder. That keeps their things apart, and lets one of them sign out or be forgotten with everything theirs. It
does not keep them from each other. Everything is under one login: the files, the key store's items, the host's local
API and its token. Anyone using that login can open any person's window, read their folder, and ask the key store for
their keys. Touch ID before the identity signs ([0578](0578-you-confirm-it-is-you-before-your-identity-signs.md)) asks
for the login's own presence, not the person's. `~/.kuraa` opened by the login alone
([0579](0579-your-folder-opened-by-you-alone.md)) keeps out other logins, not the people sharing one.

0479 left a password on a person for later (*"that will take some thinking"*). The review found the code already
behaves as though the login were the boundary, and the wiki half said so (the Desktop app page). Nothing said it as a
rule.

## Decided

- **Between people on one computer, the boundary is the computer's login.** Kuraa keeps each person's things in their
  own folder and key store items to keep them in order, not to keep them from each other. People who must not read
  each other's work use logins of their own. Kuraa on each login is separate, as two computers are. That is the
  system's protection, and the only one Kuraa relies on.
- **No password on a person at one login.** It would lock a door whose walls are open: the files, the key store and
  the host all belong to the login, so anyone using it could get around the password. 0479's item is settled this
  way.
- **A server is not a computer shared this way.** People with accounts or server devices there are kept apart by
  Kuraa itself, with their keys sealed by their passkeys
  ([0709](0709-a-servers-keys-open-only-while-you-are-there.md)), because they share no login on it. Its operator's
  trust is [0073](0073-encrypted-spaces.md)'s to narrow.
- **A phone** is the same: its login is the boundary, its lock what keeps others out. On Android, the phone's users are
  logins of their own.

## Said

- The wiki's [Keys and codes](../wiki/Keys-and-codes.md), under *Where things are kept*, and the
  [Desktop app](../wiki/Desktop-app.md) page, which already said that anyone using the login can open everyone's windows.

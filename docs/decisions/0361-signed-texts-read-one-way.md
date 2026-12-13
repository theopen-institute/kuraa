---
status: done
area: people
---
# 0361 · Signed texts read one way only

> Follows the second review of the core (3 December 2026, kept outside the repository): its finding 8, *"signed
> messages are joined strings, not unambiguous by construction … write any new signed message with compact-encoding,
> and convert the rest at the next protocol break"*, and its note on [0163](0163-legacy-gone-and-libraries.md), which
> kept the invite link's `|` codec. Interprets [0339](0339-signed-texts-built-once.md) (signed texts built once, in the
> kernel).

**Status: built.** The owner: *"finish everything that's left"*.

## What was found

Everything a device signs is a text of fields joined by NUL (`\0`), lists in it by commas: an identity's events (0066),
the workspace's records and policy operations, grants, invite links. Such a text can be read two ways if a field can
hold a NUL, or an item of a list a comma; then one signature could stand for two different things. The review found no
way to make use of it, and neither did this look:

- Every field is a key, a hash, a number or a word of the protocol's own, by the shape it is checked against when it
  comes in (0163's zod shapes), so none holds a separator; a path in a rule holds no NUL (`isRulePath`).
- An operation's own fields, in the middle of a policy text, are as many as its kind says; an optional one at its end
  (a cutoff, a space) has a form none of what follows it has (parents' hashes, the signer's key).
- The free text is a person's or a device's **name** (in a vouch, as its last field; in a record, in the middle), and
  a record's **workspace** (refused unless it is this one, but after its signature was checked). A NUL in either was
  not refused.

And one thing that was broken: an invite link's fields are joined by `|`, and the name of the device that made it was
one of them as it was. A device whose name holds a `|` ("Studio | Mac") made links every device refused as damaged.

## What is built

- **One way to build a signed text**, in the kernel: `signedText(...fields)` joins fields by NUL and refuses one that
  holds a NUL; `signedList(items)` joins a list by commas and refuses an item that holds one. Every signed text is built
  with them (an identity's events and vouches in the kernel; records, policy operations, grants, link proofs, spaces'
  IDs and invite links in the host). Nothing that is signed could be read two ways, by how it is built.
- **What comes in is refused earlier**, by its shape: a record whose name or workspace holds a NUL is not a record.
- **Not one byte of what is signed changes**: each text is what it was (checked against the hand-made joins for
  every kind of text and every optional part), so identities' IDs, operations' hashes and every signature kept stay
  as they are. It is not a protocol break.
- **An invite link keeps a name that holds `|`**: written in the link as `%7C`, and `%` as `%25`, read back as it was.
  The name is not signed, only shown, so a link made by an older device reads as before, unless its maker's name has
  `%7C` or `%25` in it.

## Why not compact-encoding now

Converting the texts to a binary encoding, as the review suggests for the next protocol break, would change every
identity's ID (the hash of its first event's text) and every policy operation's hash (by which the next names it):
the old texts would have to be read, and their signatures checked, beside the new ones for as long as any workspace
or identity made before is used, as no one can sign again what others signed. With every field of the texts unable to
hold a separator, a second encoding would buy nothing these texts lack. A new kind of signed message is built with
`signedText`, or, if it carries free text in more than one field, with a length-prefixed encoding of its own; at a
protocol break made for another reason, this is weighed again.

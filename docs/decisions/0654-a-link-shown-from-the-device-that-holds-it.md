---
status: done
area: editor
changes: [0121, 0136]
---
# 0654 · A link shown from the device that holds it

> Amends [0121](0121-server-review.md)'s link key (only its holder joins by a link) and
> [0136](0136-what-a-review-of-the-whole-application-found.md)'s hello (a device joined shows its link to a member that
> has not heard of it).

**Status: found in a review of the keys (2026-12-12), fix asked for by the owner; built.**

## Where it stood

Since 0121 an invite link has a key of its own. A device joining by it shows the link without that key's secret half,
and the link key's word for the signing key its join is made with (`linkProof`, over the workspace, the link and that
signing key). The device letting it in checks that word and lets it in (`hearing.ts`): it is welcomed with the
workspace's secret and its records, and may fetch.

The word named the signing key, and nothing of the device showing it. And a joining device shows it to whomever it
reaches on the link's topic, as it must, not yet knowing who is in: a device removed from the workspace, which still
knows the topics of the links it saw; a stranger announcing on the topic; whoever is at a TCP hint, which a link does
not sign. A joined device shows it again, to members that have not heard of it (0136). Any of them could connect to a
member from a key of its own, show the link and the word again, and be let in: given the secret (a new one too, made
when that device was removed), and for a link for one person, the link used up in its holder's place. Its join in the
policy could not be made so (the join is signed by the signing key itself, and judged by it), so it read nothing
another's role kept from it; but a device removed came back to the secret and the workspace's own branch, as if never
removed.

## What is decided

1. **The signing key says which device shows the link.** A device joining, or joined and showing its link (0136), says
   in its hello the signing key's own word that it joins from this device: a signature by that key over the workspace,
   the link, the key and the device's own key (`kuraa-link-holder`, `holderProof`). The device's key is the one its
   connection proves (every connection does), so the word holds for that device and no other.
2. **It is checked before anyone is let in by a link of its own key**, after the link key's word: the signature is the
   signing key's, and the device it names is the device on the connection. Shown from another device, the hello is
   turned away, nothing given and nothing used up.
3. **A hello without it is turned away** where the link has a key, as an older Kuraa's says: *the device's Kuraa is
   older than this one's: update it to join by this link*. No older form is taken: a Kuraa joining by a link is new,
   and taking the old form would keep the hole.
4. **The link key's word stays as it is.** It is in every join in the policy, which every device judges again; the new
   word is the hello's alone.

## Not decided

The review found, beside this one, that removing a person or a device does not unlink the links for anyone they hold,
by which a person removed may join again; that a device removed may still be the one to welcome a device joining (the
secret it gives is checked only where a server gives it); and that a link for one person shown at two members at once
lets two devices in before the link's use reaches the other. Each a step of its own. *Settled by [0659](0659-links-after-a-removal.md).*

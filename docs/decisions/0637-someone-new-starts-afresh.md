# 0637 · Someone new starts afresh: no folder given to another, no identity made from a name kept

> Narrows [0402](0402-signing-out-of-a-device.md) (a folder of no one's reused for whoever signs in next) and
> [0479](0479-several-people-signed-in-at-once.md)'s step 5 (someone new's folder "free again" for the next), and
> [0038](0038-equal-peers.md)'s identity made from your name without your asking.

**Status: accepted; built.** Found in use by the owner (2026-12-11): *"I clicked on New window as… then Someone new, but
I was sort of half-logged in as Chester Pendleton. The menu was showing that name checked, but none of the workspaces
were available. It also didn't ask me to create a new identity."*

## What happened

On 2026-12-08 someone new was signed in beside the owner (folder `b333…`, its hub at port 51247), and Chester Pendelton
typed into its welcome. Memory ran short and that hub was closed while its window stayed open (0479's *Found in use*),
so the page kept the name in its browser storage (by the folder, `kuraa@b333…/kuraa:settings`, 0402) but making the
identity failed unsaid. A second **Someone new** made the Chester in use, in another folder. The first, not yet made,
was signed out as the app next started, its folder kept, empty, for the next.

On 2026-12-11 **Someone new** was given that folder again, its hub at the same address (the port is kept by the folder,
in the app's data for it). The page found its old settings there, complete: a name, an email, a colour and the hub's
code. It took them for this person's and showed no welcome, and App.vue made an identity from the name, as 0038 has
it, without asking: a second Chester Pendelton, with no workspaces, the window's person in the Accounts menu. Its device
was named after the computer's host name, as the welcome never asked.

Two things let it happen: a folder no one is in was kept and given to the next person, with what the page kept by it;
and a name kept in the browser was enough to make an identity on a host that had none.

## What it is now

**A folder no one is in is never given to anyone else** (`DevicePeople`). Someone new and signing out each take a new
folder. Someone new who is signed out before saying who they are has their folder let go of, with the app's for it
(their hub's address among it), as one left when someone kept here is chosen already was (0402). As the app starts,
folders no one is in and no one is signed in to, kept by a device before this, are let go of (`tidy`). The first
person's folder stays listed whatever is in it, as `people.json` always has it, but once forgotten (0402 step 3) it is
not given to anyone else: their page's storage is kept by it (scope `''`), never set apart, and would be the next
person's.

So what a page kept in its browser for someone is never another's: a new folder has a scope, and a hub address, no page
has used.

**A name kept in the browser alone makes no identity** (`App.vue`, `nameOnlyKept` in `settings.ts`). Where the page's
name is the one its browser kept, and nothing given for this page now says it (a link's `?name=`, the app's, git's, the
development server's), and the host has no identity, the page lets the kept name, email and colour go and shows the
welcome, with nothing of them in it. A name given for the page, or typed in the welcome or Settings, makes the identity
as before (0038). A welcome whose identity could not be made (its hub unreachable) is asked again as the page next
loads, rather than made from what it kept.

## Not done

- What a page kept for a folder let go of stays in the browser's (the app's WebKit's) storage, under a scope no page
  will use again. The host cannot reach a page's storage, and a page for that folder is never opened again to forget it.
- The first person's page storage (scope `''`) is not forgotten as they are, for the same reason; their folder is not
  given to anyone else instead.

---
status: done
area: interface
---
# 0502 · Links to Settings, and to documents by their id

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0642](0642-people-added-by-a-servers-owner.md).
<!-- /made -->

Adds to [0391](0391-the-platform-for-the-host.md) (step 2, the `kuraa:` links) and
[0183](0183-settings-opened-at-a-place.md) (Settings opened at a place). Outside the owner's hold on Kuraa links
(2026-12-04), which is about invite links on a domain that open the app (0221, step 8): these are `kuraa:` links,
followed only by an app already on the device.

**Status: built.** The owner (2026-12-08): *"What about implementing a url scheme for opening things directly in kuraa?
This could be used for a number of things, including opening files or directing users towards a settings panel for
generating device sync words."* The scheme was there (0391); what it lacked was asked, and agreed: Settings at a place,
links that never carry pairing words, documents by their id with a link to copy, and a wiki page. And: *"I would,
however, like the server login to send someone to the location where they can generate/input them themselves."*

## 1. `kuraa://settings`: Settings at a place

- `kuraa://settings?section=…`: `you` (also with nothing named), `document`, `workspace`, `host` (`device` opens it too,
  as 0485), or `components`, with `&kind=formats|blocks|features` and `&id=` a component, as 0183's place.
- In You, `&open=` one of three parts:
  - `add-device`: **Add a device…**, at *Another computer or phone*, where the words the new device shows are typed.
  - `add-browser`: **Add a device… › A browser, on a server**, with `&server=` the server's address filled in (its
    origin, on http or https alone; anything else is left out, for the person to type).
  - `sign-in`: **Sign in here as you from another device** unfolded, where this device shows its words (where it has no
    identity yet: one that has one lands on You).
- Any other section, kind or part is a link not understood, said as such.
- Not asked about, as opening a document is not: it changes nothing. It is this window's Settings, whichever workspace is
  open, or none; `&person=` someone else's signed in here is refused, as 0479 refuses their other links.
- Settings open already goes to the place: the window counts each place asked for and watches the count, so the same
  link followed twice opens its part again.

## 2. Pairing words and a server's code are never in a link

Any web page may open a `kuraa:` link. A link that typed the words in (`kuraa://pair?words=…`), or a server's code, would
let a page sign a device of its own in as the person, the very thing *No one from Kuraa will ever ask you for them*
guards against. So a link opens where the words or the code are shown or typed, and nothing more: it presses no
**Show three words here**, fills in no words or code, and reads none given (`&code=` is not read). Adding a browser on a
server still asks the person to approve, naming the server, its domain and its key, after they type its code.

The one thing a link fills in is a server's address, from that server's own sign-in page: the address is no secret,
the page says it in words beside the link, and the code that signs in is still the person's to type.

## 3. The server's sign-in page links there

A server's sign-in page, approving the browser from the Kuraa app, said where to go in words alone (*Settings › You ›
Add a device… › A browser, on a server*). It now has **Open it in the Kuraa app** beneath the code:
`kuraa://settings?section=you&open=add-browser&server=<its origin>`. Where the app is on that computer, it opens there,
the address filled in and the code field focused; where it is not, nothing opens (or the browser says so), and the
words above still say where to go. The page's policy is unchanged: a link followed is not a request the policy governs.

The welcome's own words (*On the device holding your identity, open Settings › You › Add a device…*) stay words: they
send the person to another device, where a link on this one cannot reach.

## 4. A document by its id

- `kuraa://open?workspace=…&doc=k7f3q2`: the document carrying that id (0182), wherever it was moved or renamed;
  `doc=k7f3q2%23the-harbour` at a heading, and `doc=doc:k7f3q2` read too. Followed as a `doc:` link in a document is,
  through the `openLink` slot: by the Links component, where it is on; where it is not, or no document has the id, said.
- Links waits for where each id is before it follows one, rather than saying it is still loading: a link from another
  app comes as its workspace opens. Its list from another workspace is dropped as it starts in another.
- **Copy Kuraa link**, among the open document's commands (the palette), where the app opens `kuraa:` links: the open
  document's link on the clipboard. Its workspace by name, as the name is the same on each device (0061) where the
  list's ids are each device's own (made from the name it was added under); the document by its id where its header
  has one, else by its path. It gives no document an id: Links does, as a document is linked to or bookmarked.

## 5. Said on the wiki

The desktop app's page lists every link (*Links to Kuraa*), which 0391 had said in its record alone.

## Not now

- **Open With in Finder or Explorer** (a file outside any workspace opened by the app, its kinds declared to the
  system): a mechanism of its own, and a question of where such a file opens; not asked for yet.
- **The platform contract's word for the links** (`platform-kit`'s `links`): unchanged. The page reads them; the apps pass
  on every `kuraa:` link as they are, so a new action needs nothing of them. *Decided against: the apps pass on every kuraa: link as it is, so nothing is needed of it.*
- **Untried on the devices**, as 0391's links were: the parsing and following are tested, the parts of Settings opened
  have been built and type-checked.

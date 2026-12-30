---
status: done
area: components
---
# 0218 · Search's properties from other components

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0990](0990-search-by-links-and-citations.md).
<!-- /made -->

**Status: built.** Step 4 of [0203](0203-search-by-properties.md): Search offers an extension point,
`search.properties` ([0146](0146-components-own-extension-points.md)), through which other components add
properties that a search can be narrowed by. Annotations is the first to add any: `code` and `comments`. To make
this possible, a host half's contribution may now be made from that component's own context.

The owner, after step 3: *"Merge then go ahead with 4."*

## What is decided

### The point

`@kuraa/search/contract` is a new contract entry. It holds the point, `PROPERTIES` (`search.properties`, version 1,
on the host), and its types. A component contributes a **`PropertySource`**:

- **`properties`**: each property's `key`, its `kind` and `about`.
  - `key` is what is typed before the colon: small letters, digits and dashes, starting with a letter (`code`).
  - `kind` is one of text, tags, number, date or checkbox. It decides how a condition compares values and what is
    suggested after the colon, as for a header field ([0217](0217-search-suggests-properties.md)).
  - `about` is a few words for **Narrow by**.
- **`values(paths, keys)`**: the values of the asked keys for the asked files, by path. A value is text, a number,
  true or false, a day (`YYYY-MM-DD`), or a list of text. A file with nothing for a key leaves it out.

**When Search asks.** A component is asked only for a search with a condition on one of its keys that has a value
to compare (`code:` alone asks nothing yet). It is asked for the files the words have found, or for every file where
there are no words. It is also asked, for every file, when the field asks what a search can be narrowed by
(`GET properties`).

**When Search stops waiting.** Search waits at most four seconds. After that, or where the component fails, it
takes the answer as nothing and logs why; the search goes on.

**Which keys are taken.**

- A key that is not a key, is a built-in's (`words`, `tag`, `in`…), or was added first by a component listed
  earlier is passed over and logged once. A component cannot change what a built-in means.
- An added key is read before a header field of the same name. The field is still reached as `header.<key>`, as a
  field named like a built-in is (0203).
- Search keeps only plain values, and only for the component's own keys and the asked files.

**Conditions** on an added key compare the values as a header field's are compared. A list must have the value as
a whole item; text must hold what is typed; numbers and dates compare by order; ranges work. `has:<key>` asks
whether a file has any value for it, and `-` turns a condition round. A condition says whose key it is
(`Condition.from`), and the results show each file's values beside it, as for any condition.

**Suggestions.** Added keys are offered after the built-ins and before the fields, with their `about` and how many
files have each. After the colon come their values in use, periods or yes and no, by kind. **Narrow by** lists an
added key only where some file has it. `GET properties` lists them in a list of their own (`PropertyList.added`,
each with `from`). This field is absent where nothing is added, so a page and a host from before this still agree.

**Built on, softly.** With Annotations off, `code:` is no key, so `code:harbour` is searched for as words, as
before. Nothing of Search depends on any contributor.

### Annotations' `code` and `comments`

- **`code`** (tags): the codes on a document, everyone's, by their names. Each also brings the names of the codes
  it is under, so `code:Place` finds a passage coded *Harbour* where *Harbour* is under *Place*, as Retrieve does. A
  code that was merged counts as the code it was merged into.
- **`comments`** (number): how many comments are on a document (threads, not replies), everyone's.
  - `comments:>2` finds the busiest.
  - `-has:comments` finds those nobody has commented on.

Both are read from the annotation files this device holds, when asked; nothing is indexed or kept. A shown file
(a PDF, [0202](0202-highlights-and-comments-on-pdfs.md)) has them too, as its annotations are kept the same way.

### A contribution made from its component's own context (feature contract 2.12)

Annotations' values read the workspace as Annotations does: its files and its codebook, which its own settings
place. Search's context cannot do that (`companions` reads only a feature's own). A contribution is one object for
every workspace, and a hub opens several workspaces in one process, so a component cannot keep its context in a
variable of its own.

So a host half may contribute **`contributeOpened(point, (ctx) => …)`** (`@kuraa/feature-kit`, `@since 2.12`):

- The host makes it from the contributor's own `FeatureContext`, for each workspace where that component is open,
  when it is first asked for.
- The host keeps what it made while the component stays open. Once the component is closed or turned off, that is
  given up, and the contribution is made again when it opens.
- If making it fails, that is reported and the contribution is passed over, as when a contribution's function
  throws (0146).
- It is not asked for while its component is not open.
- On the page, where a half has one context anyway, such a contribution is passed over.

`contributionsTo` takes how to make one (`opened`), and `Contribution` carries `opened`. Both are optional, so a core
from before this passes such contributions over, as it would any it cannot use.

## Not decided

- **Other contributors.** Links (`links-to:`, `linked-from:`), references (`cites:`), a document's own files. Each is
  its own component's to add, on this point. *Done in [0990](0990-search-by-links-and-citations.md): links and
  citations (the Library's); a document's own files are in its Later.*
- **Caching.** Annotations reads its files at each search that asks. A workspace with many annotations may want an
  index kept as they change, which would be Annotations' to keep. *Known limit.*
- **Saved searches**, 0203's step 5. *Done in [0220](0220-saved-searches.md).*

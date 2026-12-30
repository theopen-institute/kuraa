---
status: done
area: process
---
# 0703 · The decisions index, made from the records

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0704](0704-what-the-records-leave-open.md) and [0889](0889-fewer-merges-stopped-for-nothing.md).
<!-- /made -->

**Status: asked for by the owner (2026-12-13); built.** The owner asked how large the decision records had grown and
whether to consolidate or reorganize them, then, of the answer: *"Yes, do all of this"*.

## What had grown

In four weeks (16 November to 13 December 2026), 694 records (numbered to 0702, eight numbers never used), 845,000
words: fifteen times the wiki. The README's index was 485 KB, a row of 700 characters on average for each record, too
large for anyone, or any chat, to read; and as each merge added a row at its foot, two branches' rows conflicted there.
What was still in force could not be told: twelve rows said *superseded*, but over a hundred said a record *changes*,
*revises* or *undoes* another, in words of every kind, in the row, in the record's head, or in its status line, which
was often stale (0702's still said *nothing built yet* with all six steps merged; 0221's *Nothing built* with phones
running a host). Some records had become work logs (0426, nine *Step 5 (… batch), as built* sections) and checklists
(0613, edited 43 times). And two chats would take the same next number, for merge-to-main to refuse (its exit 4) and
the chat to renumber by hand.

The records are kept as they are: about 465 files of code and 533 links in the wiki name them by number, and as a
history they are sound. What changes is how they are found, and what says which still stand.

## The decision

1. **A header on each record**, before its title: `status` (*proposed*, *decided*, *in progress*, *done*,
   *withdrawn*), `area` (one of twelve), and, where it has them, `changes` (earlier records it changes in part) and
   `replaces` (earlier records it puts wholly out of force). *Replaced* is not a status: a record is replaced when a
   later one says it replaces it.
2. **The index made from the headers**, by `node scripts/decisions.mjs --write`: the areas, each with a few words on
   where it stands and which wiki pages say what is true now, then its records, one short row each (number, title, and
   where it stands: its status, or *replaced by*, with *changed by* after); and the records still open, in every area.
   109 KB in place of 485. Its words are `docs/decisions/areas.md`'s; README.md is never edited by hand.
3. **Each record says what later records did to it**: under its title, between two comments, *Replaced by …* and
   *Changed by …*, made from the later records' headers. A record that is no longer in force says so at its top, and no
   one has to remember to go back and say it.
4. **The wiki is where an area's present is said**, not a new page of summaries: Policy, Working together, Servers and
   Making components already were that, and were checked against the records in force (below). Each area in the index
   names its pages and, for the four with the longest chains, the records to read first.
5. **A record holds the decision, not the building of it.** As a step is built it is marked in a word and `status`
   changed; what was built batch by batch is the commits' to say. A review lists its findings once and strikes them as
   they are done. Records written before are left as they are.
6. **The number is mended at the merge.** merge-to-main asks the repository to tidy what merging main left
   (`git config claude.tidyMerge`, `node scripts/decisions.mjs --tidy <main>`): a record of the branch whose number
   main has meanwhile taken is given the next free one, and the lines the branch added are changed to say it (every
   mention in Markdown; in other files, those on a comment line or naming `decisions/`). A line it would not change on
   its own is listed, nothing is committed, and merge-to-main stops (exit 4) for the chat to look. Otherwise the index
   and the records' lines are made again and committed, and the merge goes on. Its old refusal of two records with one
   number stays behind it.
7. **The index never conflicts**: `.gitattributes` merges README.md as a union of both sides' lines, which `--tidy`,
   or `pnpm lint`'s *not as made*, then puts right.

`pnpm lint` checks it (`scripts/lint-made.mjs`): every record has a header it can read, an area the index names, links
only to earlier records that exist, one number each, and the index and the records' lines as made.

## How the headers were filled in

By a script, from what each record already said, then read over. The status from the record's status line and the
index's tag, the newer of the two where they differed, and *in progress* where a record said some steps were built and
not whether the rest were. `changes` from the words *changes*, *revises*, *widens*, *overrides* and the like in a
record's head and its old row, and from *changed by* and *superseded in part by* in the records they named. `replaces`
only where a record was wholly out of force, each read: 0032 and 0033 (by 0038), 0036 (0039), 0038 (0066), 0088 and
0090 (0093), 0176, 0180 and 0187 (0190), 0153 and 0282 (0284), 0547 (0641), 0431 (0455), 0455 and 0620 (0643), 0017
(0064), 0095, 0104 and 0105 (0201), 0172, 0583 and 0587 (0702). A record replaced only in part (0018, 0035, 0046,
0078, 0174, 0454) is *changed*. The
area from each title, by keywords, then read area by area.

Some links will be wrong, as they were read from words: a header is put right like any other line, and `--write` puts
the rest in step. The index's long rows are gone from it; each record says the same, at more length, and the old index
is in the history.

## The wiki, checked

Two reviewers read the pages for four areas against the records in force since about 0450, and the heads of the rest.
Servers, Workspaces and hubs, Running a host and Making components: a browser on a server asks your computers as your
device, signing with its own key, and no longer opens your list itself (0583's way, ended by 0702); only people who made
a server one of their devices, or keep an account there, sign in from a browser; a server's access ended by removing it
from your devices; a feature's switch for a person their default, with exceptions on its page (0657), and what a server
keeping someone's identity may set (0699). Policy, Working together, A personal backup and Known limits: the rules
are at version 17, a key counting as a person's only by the holder's statement naming it their device (0702); `witness`
and `held` records read as history, no longer made; the records and the base in the git folder beside the workspace
(0700); what is counted per signer, and 0702's rules for links; `founded` and `claims` (0689); a room's lead held until
handed on (0246, 0617), not the lowest key's; an identity made as you say who you are (0637), not from your name;
pairing words four, not three; a browser's backups only on a server made one of your devices; and two of 0702's known
limits. Rendering and Running R code: outputs in the git folder beside the workspace (0700), not `.git/kuraa/`.

## Not done

- The old records' status lines are left as they were: the header is what says the status now. *Decided against: the header is what says the status now.*
- Code comments that 0702 made untrue (`hubApi.ts`'s `askYours`, `hub-routes.ts`: *as you confirm with your passkey*)
  were noticed, not changed. *Done in [1104](1104-small-open-items-the-host.md).*
- Whether 0533 (a browser's present key in its server's row) is wholly replaced: 0702 ended present keys but does not
  name it. *Settled: wholly, and 0702's header now says it replaces 0533.*
- Left in the wiki for want of certainty: the *kept only here* prompt for an identity copied before (0702 ends copies;
  the client still asks); *the lower key makes the merges* (against 0222, 0229); 0702's *Said plainly*, not marked built;
  where a device's code-running feature is switched (*Settings › This device* in Making components, *Host* in the app).

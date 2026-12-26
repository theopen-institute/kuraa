# The audit of joining, leaving and coming back (2026-12-25)

The ground of [1037](../../decisions/1037-joining-leaving-and-coming-back-on-one-set-of-rules.md) and
[1039](../../decisions/1039-a-persons-key-and-three-acts.md): what was read and tried before either was decided. As it
was written then, the code since changed; kept for why, not for how the code is now.

- [1-what-must-be-true.md](1-what-must-be-true.md): the rules, written before any code was read. The trials test them
  (`dev/tests/trials/`, where they are kept as `RULES.md`).
- [2a-map-person.md](2a-map-person.md), [2b-map-workspace.md](2b-map-workspace.md): every path by which a device, a
  person or a server came in, left or came back, as the code had them.
- [4-history.md](4-history.md): the failures met in use from 3 to 25 December, each against the rule it broke and the
  fix it got. People are named by their part (the owner, a second person), and workspaces and servers not at all.
- [5-conclusions-to-test.md](5-conclusions-to-test.md), [6-disproof.md](6-disproof.md),
  [7-failures-explained.md](7-failures-explained.md): what the audit concluded, how each conclusion was tried against
  real host processes, and which failures each explains.
- [8-shared-swarm-map.md](8-shared-swarm-map.md): the map for one link between two devices (1037, step 3).

Not kept: the scripts the conclusions were tried with (`s00` to `s11`, `r-behind-server`, `r-writer`, `crash`, `lib`).
The trials replaced them: `behind.test.ts` (s05, s06, s11, r-behind-server), `one-device.test.ts` (s03, s04, s10),
`stopped.test.ts` (s02, s07, s09, crash). `s08-writer` and `r-writer` (the primary device taken over) have no trial:
1037 leaves the primary device as it is.

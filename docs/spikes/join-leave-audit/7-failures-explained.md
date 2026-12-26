# 7 · Each past failure, and the defect that explains it

H and A numbers are those of `4-history.md`. Defects as revised after `6-disproof.md`:

- **D1 A device has no lasting key.** Reconnect, joining again and recovery each make a new signing key; the lists and
  the primary device name keys, not devices.
- **D2 A way in is not saved until late, and each side says "done" from what it sees alone.** What is handed over is
  in memory until the settings begin to copy; a one-person link is spent before the joiner has anything on disk.
- **D3 Being in is many memberships.** The identity's list, the settings store (a workspace with its own secret, log
  and primary device) and each workspace, with each workspace's secret kept twice (its own copy and the settings').
- **D4 Devices find each other by the secret that removal changes.** A device behind cannot be reached or told;
  servers are exempt (found by their own key).
- **D5 Two things only one device can do.** Add or remove a device (the identity's holder); settle changes (the
  primary device, which is a key: D1).
- **D6 Two families of code for one job.** Servers have a kept device key, a saved join and an address apart from
  the secret; ordinary devices have none of the three. Each way in (words, link, server sign-in, Reconnect, recovery)
  is its own sequence.

| Failure | Explained by | How sure |
| --- | --- | --- |
| H3 removed device cannot sign back in | D4, D1 | shown (s04, s05) |
| H9 only computer told it was removed | D3, D6 | inferred |
| H28a five "iPhone"s; H21 second copy; H32 "A device of yours" rows | D1 | shown (s03) |
| H28b Sign in again offers nothing; H28c chain refused | D4, D1 | inferred |
| H29 phone's work vanished | D1 (work signed by a key now out) | mended by 1005; shown working (s04) |
| H30 phone looked in, settings never came | D3, D4 | shown without a server (s05); with a server not shown |
| H31 "did not finish" on the laptop while the phone kept a new key | D2, D1 | shown (s06, crash after vouched.json) |
| H32 accepted, settings not met | D2 | shown (s02 k=2–5) |
| H32 primary device a dead phone key | D1, D5 | shown (s08, r-writer) |
| H11, H23, 1029, 1030 settings by turns or not arriving | D3 | inferred (not run: two devices at once) |
| H10, A6 two devices each begin a chain | D5 as it was before 1021 | not run |
| H12, H20 "waits for its owner" | D5 | inferred |
| H5 "paired", H6 "Done", H18 empty copy taken as a copy | D2 | H6-like shown (s07) |
| H22 server cannot be invited back | D1 (key per workspace, refused once out) | inferred |
| H2, H4, H9 a route missing on one kind of host or path | D6 | read |
| H26 data signed by a revoked key refused for good | D1 | inferred |
| A5 second settings store founded | D2 | shown (s02) |

**Not explained by any of the six:**

- Words not found, found and not reached, or slow: H5, H14, H15, H16, H17, H32's 60 s miss. Never reproduced on one
  Mac; a matter of the network between real devices.
- Streams ending and joins stalling: H7, H13, part of H19. Read only (timers where an answer should be).
- The phone back from the background: H27, four times. iOS only.
- Versions that stop meeting: H1, H20, H28d, H33. A rule (the protocol floor), with too little said when it bites.
- H25, people read out of the workspace in 0.34.0: a bug in reading the log, mended; not structure.
- H8, Confirm removed devices: the page's design, mended by 0723.
- H24's folds, H15, H22's "unreachable", H11's "does not count this device in": cause never found, here either.

**A cause that is not in the code:** at least fourteen fixes on these paths were released untried on the devices that
had failed, and the tests ran on one computer with no server, no page and nothing stopped midway.

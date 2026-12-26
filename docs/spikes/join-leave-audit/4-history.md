# 4 · History: past failures on the ways in, out and back

Made 2026-12-25 by reading only: the decision records (docs/decisions) and the memory notes. No code read, no test
run. **Every cause and every fix below is the source's claim, not a finding of this audit.** Where a source says the
cause was not found, that is said.

How to read an entry: **who/when/where** · *symptom as seen* · path · **claimed cause** · fix (record; kind) ·
came back? · open/untried.

Fix kinds: **(a)** new special case or branch · **(b)** retry, timer, backoff or bound · **(c)** new stored marker or
file · **(d)** new message, wording or log line · **(e)** new rule in the policy or protocol · **(f)** removal or
simplification.

Seen in use = a person met it on real devices. Audit/test = found by reading or by a test, never reported from use.

---

## A. Seen in use, oldest first

**H1 · Owner, 2026-12-03, own server + desktop.** *Server sat on 0.15.0 while the app ran 0.20.0; signing in from the
app failed, "not signed for this seat".* Path: signing in through a server. Claimed: a server held every release with
another protocol number, for good. Fix: 0264 (e). Came back in kind: H20 (Notes apps cut off by protocol), H28d (Mac
on 0.36.0 synced with no one), H33 (laptop gone back a version turns the server away), 0.37.0 (the second person's devices and
the server do not sync until updated). Servers on 0.16–0.20 expected to stick again (memory: servers-stuck).

**H2 · Owner, 2026-12-04/05, new install.** *A new device could only ask "What should we call you?"; a throwaway
identity was made before one could sign in from another device. Then: on a hub with no workspace the "I use Kuraa on
another device" row and all of Settings › You's identity were missing.* Path: first device / adding a device.
Claimed: identity routes answered only through a workspace's host. Fix: 0386 (a), 0410 (a). 0386's tests used a host
with one workspace, so did not show it.

**H3 · A user (feedback), 2026-12-06.** *"I messed everything up by revoking my access from my device. Now, I have to
go through every workspace on my other device, and delete it and re-add it. I can't just sign back in."* Path:
removing a device; coming back. Claimed: Revoke had no guard; signing in again was a no-op ("identity already here");
other devices refused the key before its hello. Fix: 0433 Remove… dialog, "Sign in again", `mayComeBack` (a, d, e).
0433 itself says "not tried end to end" through the hub's route and the desktop app. **Came back: H28 (21 Dec, the
owner's own iPhone), then H30, H31, H32.**

**H4 · Owner, 2026-12-06.** *Add a device… and Approve a browser… were two dialogs starting from opposite ends; the
"lost" checkbox too mild.* Path: adding a device. Fix: 0435 one entry (f, d).

**H5 · Owner, 2026-12-08, pairing an admin on their server.** *App stopped at "… was not reached: see that it runs,
and is up to date" just after finding the server by its words; restarting the server mended it; the server had
already said "paired".* Path: server pairing. Claimed: the listener's DHT announcement went stale. Fix: 0491
re-announce (b), "paired" said only once the role is given (d). Related later: H15–H18, H31, H32 (found-then-not-
reached; "done" said early).

**H6 · Someone joining by three words, 2026-12-08.** *Join stalled and gave up while the inviter's dialog said "Done:
the other computer has it".* Path: joining a workspace. Claimed: the join copied only from the first device to
welcome it; "the stream ended before its frame"; folder removed. Fix: 0518 try the next device (b), dialog wording
(d). Came back: H13 (same stream error, 106 times), H18, H19, H22.

**H7 · Owner, 2026-12-08, browser on a server of the owner's.** *Copy of a workspace stayed "<its name> (opening…)".* Path: signing
in through a server / first copy. Cause **not found** (suspects only). Fix: 0534 progress shown (d), idle limit
instead of 10-minute cap (b). **Still unexplained.** Related: H24 (tester's copy that waited).

**H8 · Owner, 2026-12-13, own devices.** *A button said "Confirm"; pressing it removed every device left unticked,
unasked — the owner's phone among them. "That's terrible."* Path: removing a device (by accident). Fix: 0723 per-device
buttons (f). Same day: *Confirm pressed again did nothing, the row stayed for good* (a device vouched before 0.29
could never take the statement) → 0727 confirm flow removed, row says "remove it, then add it again" (f, d).

**H9 · Owner's test person, 2026-12-13, server-held identity, one computer.** *The only computer said it "was removed
from your workspaces on another of your devices"; Sign in again asked for words or a recovery key that did not exist;
the workspace said "ask them for a new invite link, then choose Join again" with no Join again shown.* Path: device
judged out with no way back. Claimed: after the 0.29 break (0712) a key counts only by a statement. Fix: 0732
"added before, not removed" (a, d); 0730 Join again… button (a, d). 0730 Later still open: joining again in the same
folder.

**H10 · Owner, 2026-12-13, iPhone + Mac.** *Three workspaces began a new policy base every few seconds, by turns on
the two devices (~900–1300 records each); nothing said so; found only by reading the iPhone's log for a slow start.*
Path: policy log and its writer; two of one person's devices acting at once. Claimed first: each counted the other
out (0731, a). **0731 did not stop it.** Claimed second: the fresh start was not followed by today's rules (0735, a;
0737). Also 0733 cap of three an hour and a Settings line (b, d). Same shape later: H23 (settings entry written by
turns), A6/A7 (two owner devices each begin a chain).

**H11 · Owner, 2026-12-13→18, desktop ↔ iPhone.** *Personal settings did not come in from the iPhone: "waiting for the
workspace's policy (…)"; 69 × "the stream ended before its frame"; on 14 Dec "settling stopped for good … does
not count this device in".* Path: settings store. Claimed: the settings' fresh start was never "whole" (0819, a/e);
the stream error = a device turning another away silently (0901: wait 10 s to be let in, ask again once (b); refusal
says why (d)). The "does not count this device in" line: **unexplained** in the note. Identity had been recovered on
the desktop on 14 Dec. **Came back: H30 (21–25 Dec), H32 (25 Dec).**

**H12 · Owner, 2026-12-14, Mac + phone.** *two workspaces told their own owner the workspace "waits for
its owner to begin it again. Ask them for a new invite link". After claiming on the Mac, the phone kept saying "Kuraa
no longer counts you as this workspace's owner", offering only Claim ownership… (a second beginning).* Path: policy
log after the break; primary device. Fix: 0747 said plainly, way on offered (d, a); 0813 "Claimed it already on
another device?" + Join again… (d, a); 0750 settings store started late in place (a); 0751 duplicate `signs` records
at each open stopped (a). Related: H20, H30c (1030).

**H13 · Owner's Mac log, 13–18 Dec.** *"The stream ended before its frame" 106 times in five days.* Path: any link's
start (joining, a phone waking). Claimed: each end lets the other in on its own and fetches at once; the slower end
closes the stream. Fix: 0901 (b, d). Earlier seen in H6.

**H14 · Owner, 2026-12-14, a family member's iPhone + Mac.** *Words shown on the Mac, typed on the iPhone: "No
computer is offering this code". The Mac's Settings said both "keeps your identity" and "Your identity is kept on
another device of yours".* Path: adding a device by words. Claimed: the taker looked once; words shown before they
could be found; every failure had one message. Fix: 0748 keep looking, show words when findable (b), messages (d).
**Came back: H15, H16, H31 (13–20 s to be found), H32 (missed for 60 s).**

**H15 · Owner, 2026-12-15, two computers on one network.** *Words typed: "found, but could not be reached: a router or
firewall … Try again with both on the same network" — they were.* Path: invite by words. **Cause not found**; nothing
was logged. Fix: 0836 says what it saw, logs tries (d).

**H16 · Owner, 2026-12-15.** *Invite words slow to come (4.5–7 s), nothing shown meanwhile.* Fix: 0837 a swarm made
ahead (a), shown coming (d). Came back as slowness in H31/H32.

**H17 · Owner, 2026-12-16.** *"The process of joining a workspace by a link or words has proven to be very
unreliable … it's hard to get started", though the sharer had a server.* Path: joining a workspace. Claimed: the first
meeting had no relay. Fix: 0850 server relay named in links and words (a, e); 0867 your own words through your relays
(a). Open: a relay for people with no server; a waiting room. 0921 (network sim, 19 Dec): "all scenarios pass, field
failures lie outside" it.

**H18 · A third person's PC, 2026-12-16, same LAN as the owner.** *Joined a sealed workspace, got an empty copy named
"Shared workspace", wrote in it; their work (10 commits) was silently ignored by the owner's laptop.* Path: joining a
workspace. Claimed: a copy with no history accepted as a copy. Fix: 0846 copy waits for history, `history-awaited`
mark (a, c, d); 0962 Health line (d). 0962 had a real bug found at 0.37.0's release.

**H19 · Owner, 2026-12-19.** *"The biggest problem that Kuraa has right now is inconsistency with network operations,
especially finding/downloading/joining new workspaces."* (0921). Sim built; found a 6.4 s join through a server
(0996: the node's close waited on the DHT; fixed, a). Field causes not reproduced.

**H20 · Owner, 2026-12-17, Kuraa Notes on Mac + iPhone.** *Notes stopped syncing with the desktop since ~0.28; the Mac
Notes app said "No other devices yet"; nothing logged.* Path: device left behind; policy log. Claimed: Notes apps never
updated (protocol floor), and the Notes workspace had a genesis and no start, so every copy "waits for its owner".
Fix: none in code for the block; way back told to the owner by hand (Claim ownership… on the desktop, then rejoin each
by link). Updates: 0872 Sparkle. **Told, not confirmed done.**

**H21 · Owner's Mac, 2026-12-18, the testers' workspace.** *Health said for ever that a device was "not let in": a device already
in had opened an invite link and made a second copy that never counted.* Path: joining by link when already in.
Fix: 0883 admit a device in already, join in place, hide moot clashes (a). **Untried on devices.** Came back in kind:
H28a (five "iPhone"s from four fresh joins in a week), H32 (rows "A device of yours (…)").

**H22 · Owner, 2026-12-18/19, a workspace + its server + iPhone.** *The server's join stopped at "looking for a
device…", its folder gone; the phone's Add a server said "unreachable" with nothing reaching the server. A server
taken out on 18 Dec could not be invited back: three handovers from the iPhone failed (could not connect).* Path:
removing a server; server coming back. Claimed: the server keeps one device key per workspace and members' firewalls
refuse a key that is out. Fix: 0933 server forgets the key (a). A server whose copy was already deleted keeps the old
key: **delete a file by hand**. The first symptom ("unreachable", no request at the server) has no claimed cause.

**H23 · Owner, 15–18 Dec, Mac + iPhone.** *One workspace's entry in "your settings" rewritten by the two devices by
turns: 417 commits on 15 Dec, 53 on 18 Dec.* Path: settings store. Claimed: "likely" server keys differing while
records catch up. Fix: 0896 (logging, Later), 0935 holders said together/written less (a). **Came back: 1029 (old
secret written over the new, 85 writes a minute each in a test), 1030 (a claimed workspace written by turns; one case
still open).**

**H24 · A second person, 2026-12-18.** *Fold state did not follow them between devices (settings not syncing?); a copy in their menu
waited for ever; two rows for one server; a server named for a stale device; two devices that "could not be
reached".* Paths: settings store; server devices. Folds: **unexplained** ("needs which devices"). Copy that waited:
claimed a server device's copy with sealed history and no key → 0961 "Here, but locked…" (d). Unreachable devices:
need logs, **open**. Names: 0856, 0895, 0937, 0953 (d, a).

**H25 · Owner + a second person, 2026-12-19, 0.34.0.** *Copying the testers' workspace to the phone waited on "person:3" (the second person). Every
device read a second person and a second identity of the owner's out of the workspace. The second person's Health: "You put the owner in …
not in the workspace" three times; Make it again → "You may not make that change".* Path: policy log; moving/rotating
an identity (the owner's identity had been rotated/moved). Claimed: 0918's one-pass reading ended a key's word at its
identity's first change. Fix: 0.34.1 condition (a); 0929 comparison test, reread kept in `policy-reading.json`, Health
line (c, d); 0937 judge before writing, wording, Dismiss kept per device (a, d, c). Owner (22 Dec): this was "a major
point of friction recently". Later audits found the same class again (A3–A7).

**H26 · Sealed-refs trial, 2026-12-19, iPhone log.** *The iPhone refused the Mac's device data every few minutes for
good (signed by a key revoked on the 14th); a workspace on the iPhone waited at each start for seven operations no
device holds.* Path: key change after recovery. Fix: 0934 data signed again at start (a); 0935 held work waits for
nothing (a).

**H27 · Owner, iPhone, 19–25 Dec.** *App came back from the background "offline" until force-quit (0943). 21 Dec: 401
after the host restarted, until force-quit (1006). 23 Dec: own host lost 10–13 s on coming back (1015). 25 Dec:
"screen-reload-after-start-in-ios" (1036, unmerged).* Path: phone put in the background and coming back. Claimed
causes differ each time; 1015: "which of the two waits it was is not proven". Fixes: 0943 (b), 1006 (a), 1015 (b),
1036 (a). **Each untried on a phone when merged; reported again four times.**

**H28 · Owner, 2026-12-21, iPhone + Mac, 0.36.x.** Removed the iPhone by mistake; it could not come back.
- a. *People listed five "iPhone"s (four fresh joins in a week); removing one "duplicate" revoked the phone's one key
  everywhere; the "in use recently?" question did not fire.* Fix: 1004.1 one entry per device (a).
- b. *"Sign in again…" led to Settings › You, which said nothing and offered nothing.* **Why not known** ("a workspace
  that could not say what it knows … was taken, silently, for one that knew nothing"). Fix: 1004.2 second way to judge
  "removed" (a), 1004.3 log line (d). Still open in 1004 Later.
- c. *After signing in again the Mac refused the phone's sealed chain over and over.* Fix: 1004.5 (a).
- d. *The Mac had synced the testers' workspace with no one since updating to 0.36.0 that morning* (kept an old-form link, every
  hello failed). Fix: 1004.4 (a). Workaround by hand: files renamed on the Mac.
In 0.36.2. This is H3 again, two weeks after 0433.

**H29 · Same day.** *Eight documents and nine pictures made on the phone that morning vanished, nothing said.* Path:
work of a removed-then-returned device. Claimed: merges refused commits signed by the revoked key. Fix: 1005 device
puts its own work back, `returned.json` (c, a). Restored by hand on 22 Dec. **Unreleased at the time, untried on
devices.** A device removed as lost still loses unsent work (1005 Later).

**H30 · Owner, 21→25 Dec, iPhone.** *The phone looked signed in (shared workspaces synced) but a workspace made on the
laptop (a sealed workspace) never appeared; no server to send reports to; nothing said why. It was turned away "hundreds of
times" for four days.* Path: settings store; workspace secrets after removal and re-sign-in. Claimed: the removal made
a new secret for the settings (0916); the phone, already holding the store, took nothing when vouched for
(`joinNow`: "already this store"). Fix: 1025 take what is handed, You says settings lost a device, **Reconnect…**
(a, d); 1029 take each workspace's new secret from your list, removal keeps carrying the secret (a, e); 1030 (a).
1029 says 1025 alone "makes devices overwrite the list by turns". **All "not yet tried on devices"; needs Reconnect…,
which then failed (H31, H32).**

**H31 · Owner, 2026-12-25, iPhone + Mac, 0.37.1.** *Reconnect… showed words; typed and confirmed on the laptop, the
laptop said "The other device did not finish" within seconds, every try; Reconnect… vanished from the phone until the
app was reopened; a new signing key kept at each try.* Path: Reconnect. Claimed: the phone restarted all syncing
before answering; the card went and its words were called off; the settings' syncing never came back from closing —
**"What it waited for is not known … a test on one computer does not show it."** Fix: 1035 answer first (a), words
stay (a), closing waits 40 s a step at most (b), log lines (d), words made ready ahead (a). Released in 0.37.2
**untried on a phone**.

**H32 · Owner, 2026-12-25 evening, 0.37.2 on both.** *Reconnect accepted, settings still not met. The testers' workspace waits
for a primary device that is a phone key nothing signs with. Several "A device of yours (…)" rows. First search for
the words missed for 60 s.* Reports filed: reconnect-not-working, reconnect-words-really-slow,
multiple-copies-of-a-device-in-identity, reconnect-option. No fix; all held for this audit. See section 3.

**H33 · Owner's server log, 2026-12-25, server + laptop on 0.36.4.** *780 meetings in 22 minutes in a workspace; the
log said "laptop left".* Path: a device that does not know another to be in. Claimed: the laptop turned the server
away (after running a newer Kuraa and going back); the server took it for lost and looked again every 2 s (0985).
Fix: 1032 backoff schedule (b), logs say who turned whom away (d). How the laptop came not to know the server:
**"read in the code … not shown to be what did"**. Untried on devices.

**H34 · Owner, 2026-12-25.** *"'Confirm' is a confusing concept …"*; Add a device did not say to begin at the new
device. Path: primary device; adding a device. Fix: 1026 "primary device" wording everywhere, Add a device says where
to begin (d).

**H35 · Smaller, seen in use.** 0849 (16 Dec): server shown "Has not taken in your latest work", a false alarm (a).
0937/0953 (19–20 Dec): update-held notice repeated, naming old server device keys still members of the testers' workspace (d, a).
0963 (20 Dec): a removed server went on keeping your settings (a). 1002 (21 Dec): Sign out button unreadable;
owner asked to "merge two identities" → 1003 built then withdrawn, 1010 built then deleted (f).

## B. Found by audit or test, not reported from use

**A1 · Identity reviews, 7 Dec (0453, 0473) and 13 Dec (0702, 0708).** By reading. *Every device held the whole
identity key; a recovery kept keys by a list of what to drop; a revocation reached only forward; "a move a recovery
undid stays stuck"*. Fixes: 0454 one holder, others vouched for (e); 0702 six steps incl. `moves-made.json` (e, c);
0708 (e); 0712 the break: one rule set from a fresh start (f, e). **0712's break produced H9, H10, H12, H20.**

**A2 · Key review, 12 Dec (0654, 0659, 0670, 0676).** By reading. *A removed person or device could come back by the
link it joined by; a removed device could welcome a joiner; someone leaving made no new secret.* Fixes: rules (e) plus
four after-the-fact "make the secret anew" runs (a). 0916 (19 Dec) removed those four runs: the removal carries the
secret (e, f). **0916 is the claimed origin of H30** (new secret for the settings on a not-lost removal).

**A3 · Policy audits, 18–20 Dec (0899, 0903, 0918, 0929, 0931, 0939–0942, 0945, 0974, 0979).** By reading and tests.
Settling by owner's checkpoints (e); a handover is final (e, `kuraa.handover` c); stolen-device handovers. 0918's
build caused H25. Memory: "untried on devices until released".

**A4 · Recovery, 15–17 Dec.** 0828 by reading: joining by a colleague's link made a new identity first, after which
the recovery key was refused (a). 0863 by test: a recovered copy refused its own history, "holds changes not its
makers' to make" (a). 0862 by reading: Settings told an owner who lost everything to claim from "Send a copy…", which
cannot work (d, a). 0736: Renew… notice stayed for good without the recovery key (c, d). 0869: a claim left after a
fixed 1.5 s and could be unheard (b).

**A5 · Audit of 23 Dec (1018).** By test: *recovery on a blank computer in a sealed-refs workspace gives an empty
copy* (on main too) (a). By reading: *a device whose first copy of the settings fails founds a second store for good;
where it came from was only in memory, nothing retried* → `you.taking.json`, retry each minute with backoff,
`settings-taken.json`, "Go on without them…" (c, b, d, a). The first form of this fix was itself a regression (a
device kept no settings at all), found the next day. Also: git ref locks left by a killed Kuraa blocked every setting
change (a, 10 s rule). **"Neither tried on devices."**

**A6 · protocol-34 reviews, 22–25 Dec (1012, 1013, 1020, 1021; ~14 audit notes).** By tests and reading, round after
round: two of the owner's devices each begin the chain apart and split; a lost writer never replaced / replaced twice;
a signed-out key of the owner's takes the chain; a device away across two beginnings is stranded and told nothing;
"Confirm them on this device" pressed while the writer is only away undid what was settled (75 of 75 people out);
a join placed before its maker's statement never counts; a false dispute between two of the owner's own devices at
the upgrade; a beginning loses changes in flight and refuses file work made under the old log; recoveryByLink failed
1 in 3 on the branch. Fixes: rules (e) each round; **1021** the writer is the device the owner says (e, d);
removals: the Confirm/take-over button, the rewind, retiring (1003/1010), readers-held, shares (f). Known costs left
in the records: a device away across a writer change and a beginning joins again by a link; a device that cannot
reach the identity cannot replace a lost writer; open invite links stop at the 0.37 update.
Trial on the owner's Mac + iPhone, 25 Dec: update of 8 workspaces, choosing and moving the writer "all passed".
**H32's dead primary device came the same evening.**

**A7 · Flaky tests on these paths, unexplained.** servers-network "Could not join: no device of the workspace was
online to let you in" on unchanged main (19 Dec); past-versions-network "lets a version of a space go…" (fails alone,
1 of 2); 0.32.5 "founded again" flake (0869).

---

## 1 · Recurrences

1. **A device removed (or judged out) cannot simply come back.** H3 (6 Dec) → 0433 → H8 (13 Dec, Confirm removed
   devices) → 0723, 0727 → H9 (13 Dec) → 0730, 0732 → H28 (21 Dec, the owner's iPhone) → 1004 → H29 → 1005 → H30 →
   1025, 1029, 1030 → H31 → 1035 → **H32, still failing**. Nine records in nineteen days.
2. **Your settings do not reach the phone.** H11 (13 Dec) → 0819, 0901 → H23 (15–18 Dec, by turns) → 0896, 0935 →
   H24 (the second person's folds, unexplained) → H30 (21–25 Dec) → 1025, 1029, 1030 (+ 1018 from the audit) → H31 → 1035 →
   **H32**.
3. **Words not found, or found and not reached, or slow.** H5 (8 Dec) → 0491 → H14 (14 Dec) → 0748 → H15 (15 Dec,
   cause not found) → 0836 → H16 → 0837 → H17 → 0850, 0867 → H31 (13–20 s) → 1035 → **H32 (60 s miss, unexplained)**.
4. **Joining a workspace stalls, comes empty, or fails.** H6 (8 Dec) → 0518 → H7 (unexplained) → H13 → 0901 → H17 →
   0850 → H18 → 0846 → H19 → 0921, 0996 → H22 → 0933; flaky join test A7.
5. **The same device listed several times.** H21 (18 Dec) → 0883 → H28a (five iPhones) → 1004.1 → **H32 ("A device of
   yours (…)" rows, one per Reconnect)**. 1025 Later already says each Reconnect makes a new signing key.
6. **Two devices of one person undo or outdo each other.** H10 (base begun by turns) → 0731 (failed), 0733, 0735 →
   H23 (settings entry by turns) → 0896, 0935 → 1029, 1030 (one case open) → A6 (two chains) → 1021.
7. **The policy log waits on a device or key that is not there / reads people out.** H12, H20 (after the 0.29 break)
   → 0747, 0750, 0813 → H25 (0.34.0) → 0.34.1, 0929, 0937 → A3 → A6 → 1013, 1020, 1021 → **H32 (primary device is a
   dead phone key)**.
8. **The phone back from the background is cut off.** H27: 0943 → 1006 → 1015 → 1036.
9. **"Done" or nothing said while it was not done.** H5 ("paired"), H6 ("Done"), H18 (silent), H29 (silent loss),
   H30 (looked signed in), H31 (laptop told "did not finish" while the phone had kept a new key), H32 (accepted, not
   met).
10. **Devices on different versions silently stop meeting.** H1 → 0264 → H20 → H28d → H33; again by design at 0.37.0.

## 2 · Counts (records on these paths; one record may count under several kinds; by my reading)

| Kind | About | Examples |
| --- | --- | --- |
| (a) special case or branch | **39** | 0433, 0732, 0735, 0819, 0883, 0933, 1004 (four in one), 1025, 1029, 1030, 1035 |
| (d) message, wording or log line | **26** | 0491, 0748, 0836, 0747, 0813, 0962, 1004.3, 1025, 1026, 1032, 1035 |
| (e) policy or protocol rule | **22** | 0454, 0659, 0670, 0708, 0916, 0942, 0974, 0979, 1013, 1020, 1021, 1029 |
| (b) retry, timer, backoff, bound | **12** | 0491, 0518, 0733, 0748, 0901, 0943, 1015, 1018, 1032, 1035 |
| (c) stored marker or file | **10** | `returned.json`, `you.taking.json`, `settings-taken.json`, `renew-declined.json`, `moves-made.json`, `history-awaited`, `policy-reading.json`, `kuraa.handover`, dismissed clashes, `beginnings.json` |
| (f) removal or simplification | **7** | 0435, 0723, 0727, 0916 (four runs gone), 0712, 1013-era removals (Confirm button, rewind, retiring) |

Also: at least **9** symptoms whose cause the sources say was not found (H7, H11's "does not count this device in",
H15, H22's "unreachable", H24 ×2, H28b, H31's hang, H32's 60 s miss), and at least **14** fixes merged or released
marked "untried on devices" (0433 in part, 0883, 0943, 1005, 1015, 1018, 1025, 1029, 1030, 1032, 1035, 0933 on the
server, 0903-era policy work, 1021 until the 25 Dec trial).

## 3 · What the latest note says (reconnect-still-failing-2026-12-25)

Observed by the owner, 25 Dec evening, 0.37.2 on iPhone and Mac:
- Reconnect was accepted, but **the settings were still not met**.
- **The testers' workspace's primary device (writer) is the phone's signing key**, which nothing signs with any more;
  each Reconnect made a new signing key (four so far), and those are the **"A device of yours (…)" rows**.
- **The first search for the words missed for 60 s**, though the same offer was findable from the same Mac minutes
  later.

Causes proposed (all **claimed, unproven**):
- After the vouch the phone runs `comeBack()` (all syncing restarted) before `youJoin()`. Closing hung on "transfers
  ending" its full 40 s; the owner left the app a second later; what was handed over was only in memory, so it was
  lost and nothing retries.
- Each Reconnect makes a new signing key, so a workspace whose writer is the old key waits for a key no device holds.
- The 60 s miss: "unexplained".
- The hang, "a strong candidate", shown in the library alone, not in Kuraa or on the phone: on Bare a stream destroyed
  while a write waits does not emit `close` until that write is answered; Node emits it at once. The peers' tests run
  on Node, so none can show it.
- "1035 bounded the hang instead of finding it, and was released untried on a phone."

Four fixes were proposed (keep the signing key on Reconnect where not revoked; keep what is handed on disk, take it
first, retry at start; find the transfer that never ends; try on the iPhone before releasing). The owner approved
them, then said point fixes do not solve it and asked for this audit; **all four are held, to be treated as
hypotheses**. Warning in the note: do not have the owner sign out the old phone keys before that is tried on a copy
(a sign-out makes new secrets, "the 21 Dec cause").

**What the owner must decide** (as the note and its neighbours put it): whether any of the four goes ahead after the
audit; how joining, losing and reconnecting should work as a design. Also held for the audit: branch
`held-pairing-round-15` with the four Reconnect reports (never merge unasked).

## 4 · What the owner has said

- This audit's brief: "Point fixes have been made for months and it still fails in daily use. I want the structural
  defects found and removed, not another round of patches."
- 25 Dec: "Hold off on everything related to pairing, etc. I'm doing a comprehensive audit in another thread."
- 16 Dec (0850): "The process of joining a workspace by a link or words has proven to be very unreliable. Once it's in
  place, syncing has been better, but it's hard to get started."
- 19 Dec (0921): "The biggest problem that Kuraa has right now is inconsistency with network operations, especially
  finding/downloading/joining new workspaces. This is very difficult to test on a single network."
- 6 Dec (0433): "I would like to make it harder to do something annoying." And of an added Settings section: "All I
  wanted was cleaner key management."
- 13 Dec (0723): "There's a button that says confirm, but if the tick mark isn't checked it actually removes the
  device. That's terrible."
- 22 Dec (policy): "a major point of friction recently"; wants "less complexity and more robustness"; surprised by the
  time and complexity of 1003 ("Okay, get rid of 1003").
- 24 Dec: asks "whether finding problems every time means the design is flawed"; "These rules are meant to provide
  order among people who trust each other."
- 18 Dec (0903): workspaces are not contested goods; "owner seems simpler and cleaner without clear downsides".
- 14 Dec (0753): "comprehensive functionality with less complexity"; no heirs or votes: "too much like voting,
  embedding social dynamics into the code".
- 25 Dec (1026): "'Confirm' is a confusing concept … Can we just say that workspace owners need to designate a primary
  device for each workspace."
- 18 Dec (0883 note): find the cause and prevent it, "not fix the wording".
- 10 Dec (0611): "Shouldn't it be possible to just have the key stored somewhere and login to fetch it?"
- Standing rules in memory: no phone special cases (for every device or none); no destruction by default; say less,
  info when needed; merit over compatibility (no public use).

## Limits of this list

- The big records (0702, 1000, 1013, 1020) and open.md were searched, not read whole; the fourteen protocol-34 audit
  notes are gathered as A6, not one entry each.
- The testers' workspace's rounds 1–4 (3–16 Dec) were read only through the triage note's summary; 56 reports of 3–4 Dec are said
  there to be unswept.
- Counts in section 2 are a reading of what each record says it built, not a count of code.

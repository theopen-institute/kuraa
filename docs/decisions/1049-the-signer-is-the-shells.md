---
status: done
area: apps
changes: [0223]
---
# 1049 · The signer is the shell's: what is compiled into the app from outside its folder is in its fingerprint

**Status: built (2026-12-27), from a report and a test that failed first. Not released: the mend reaches the apps
only with the next release, which is then a whole-app update.**

Kuraa 0.38.0 was published as a code-only update ([0145](0145-code-only-updates.md)) for 0.37.2's app, on every
computer: its shell's fingerprint ([0223](0223-the-shell-is-what-it-is-made-from.md)) was 0.37.2's (Windows
`578d3fa6…`, a Mac on Apple silicon `40cb181b…`, in both releases' `update-…code.json`). But 0.38.0 changed what the
signer signs ([1041](1041-a-persons-key-and-three-acts.md): `kuraa-signs-device`, `kuraa-person-key`,
`kuraa-kept-key`, `kuraa-device-was`, in `core/host/src/signerRoles.json`, and `core/signer/src/acts.rs`), and the
desktop app's signer is compiled into its program: the crate `core/signer`, with that file read in as it is built.
Neither is under `apps/tauri/src-tauri`, so neither was in the fingerprint. 0.38.0's code then ran on 0.37.2's
program, asked its signer for a device's own word for its binding, and was refused: *Not signed: a device's key signs
no "kuraa-signs-device" message*, for every workspace. Reported from Windows on 27 December; a Mac that
took the update by itself is the same (Linux not looked at). An app installed whole as 0.38.0 is not.

## Decided

- **The fingerprint takes in what is compiled into the program from outside its folder** (`COMPILED_IN` in
  `shell-fingerprint.mjs`): the signer's crate but its tests, and `signerRoles.json`. A release that changes either
  is a whole-app update. `shell-since.mjs`, which says so before a release, reads the same list. *Built.*
- **The list is held to the crates** by a test (`code-update.test.ts`): every crate the shell's depends on by a path,
  followed on, and every file one of them reads in as it is built, is in the list, or the test fails; but what tests
  alone read and the phone's own plugin. It failed first, naming the signer and its rules. *Built.*

## Later

- The apps already so: the next release differs in its shell, so they take it whole, and their signer with it. Until
  then, installing 0.38.0 from its installer over the app mends one (the same fingerprint, the program new). Nothing
  was signed wrongly meanwhile: the signer refused. *Done: 0.39.0 was taken whole.*
- Whether code should say which signer it needs and the shell refuse code it cannot answer, apart from the
  fingerprint. Not looked at.

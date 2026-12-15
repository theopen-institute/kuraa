---
status: done
area: people
changes: [0755]
---
# 0817 · An X-Wing key made, taken whole

The owner's computer had made no X-Wing key (0755) since the desktop app's key store began making them (keyStore 1.3):
every workspace and their settings logged *this device’s X-Wing key not named: No key was made* each time they opened,
and the keychain held 321 X-Wing keys that nothing named.

`platform.keyStore`'s `make` answers with the key's public half, whole, as its declaration says. For an X-Wing key that
is 1,216 bytes; the call that reads the answer (platform-kit's `calls.ts`) took only 32, as a signing or box key's, and
threw anything else away as no key made, after the app had kept the key in the store by its name. So each time a key was
asked for, one more was made and kept, and none was named; what is sealed to this device went on being sealed to its box
key alone.

**Decided.** The answer is read by the kind asked for: 2,432 hex digits for `xwing`, 64 for the others. The keys left in
a store before are named by nothing (no `xwing.json` was written for any), and the app never reads them: the owner's
were taken out of the keychain by hand. No carry: on a device that made none, the next time a workspace opens one is
made and named. Done.

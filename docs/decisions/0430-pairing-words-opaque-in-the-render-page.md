---
status: done
area: people
---
# 0430 · Pairing words' OPAQUE run in the render page

How pairing words ([0171](0171-pairing-words.md)) work on an iPhone, whose host runs no WebAssembly. Extends
[0300](0300-renders-handed-to-where-webassembly-runs.md)'s render page to a second kind of work.

**Status: built.** The owner (2026-12-06) found *Sign in from your other device* failing on the iPhone with
"WebAssembly is not defined", weighed CPace in plain JavaScript against it, and chose to keep OPAQUE for now.

## What failed

Pairing words prove both sides know the words by OPAQUE, from `@serenity-kit/opaque`: Rust's `opaque-ke` as
WebAssembly, its bytes inlined in the package. An iPhone's host (Bare, V8 without a JIT) has no `WebAssembly`, as 0300
found for pandoc and Typst; pairing was missed then. So on an iPhone neither side of a code worked: typing words
another device showed (signing in, joining by an invite's words) nor showing them (Settings › You, an invitation).
A pasted identity line or invite link never used OPAQUE, and worked.

## OPAQUE's steps handed to the page

OPAQUE as pairing uses it is eight functions of plain data (strings in, strings out; the client's finish gives nothing
for wrong words). `pairing.ts` runs each through an `OpaqueRunner` (`PairOptions.opaque`), by its name as
`side.function` of the library; absent, `localOpaque` runs it in the host, the library loaded only when first asked for
(a dynamic import, which esbuild keeps lazy in the Bare bundle), so a host without WebAssembly never loads it. The
exchange's messages and the protocol (`kuraa-pair/1`) are unchanged, so an iPhone and a computer pair as two computers
do: the two sides need not run the steps alike.

The hub gives its hosts, and its own sign-in and join, a runner that hands the steps to its render page
(`RenderPage.opaque`) when it has a render page and `typeof WebAssembly === 'undefined'`: an iPhone's. Elsewhere,
including a computer's hub with `KURAA_RENDER_PAGE=1`, steps run in the host. On the page's socket (`render-wire.ts`):
`{type:'opaque', id, step, input}` from the host, answered by `{type:'answer', id, output?}` or `{type:'failed', id,
message}`. The page refuses a step not in `OPAQUE_STEPS`, and runs the rest on its main thread, which nothing else
uses: the stretched steps (the client's finish of registering and of logging in, Argon2id, `memory-constrained`) take
up to about a second each, the rest milliseconds. The library is a chunk of its own, loaded when first asked for. Its policy is
0300's (`'wasm-unsafe-eval'`); the app's page stays without it.

A redeemer runs its first login step before it looks for the offer, so a step that cannot run (no render page) is said
at once, not as "no computer is offering this code" a minute later. An offer whose record cannot be made ends
`cancelled`. A page that is not there yet is waited for as a job waits for it (20 s).

## What it costs

- **The page must be there.** An offer stands for 10 minutes: an iPhone that puts Kuraa in the background meanwhile
  pauses the page, and a device typing the words then gets no answer until it is in front again. The page connects
  only once the hub serves it the render tools (`tools.json`), as the iOS app's always does.
- **Lockdown Mode** turns WebAssembly off in WebKit too: there neither place runs OPAQUE, and pairing words, like
  renders, do not work. CPace on `@noble/curves` in plain JavaScript, weighed and put off, would run anywhere.
- **Two ways to run it**, tested both ways: `pairing.test.ts` pairs with the steps run elsewhere (each step's input and
  output through JSON, later), on either side; `render-page.test.ts` the hub's half; `render-page.spec.ts` a login
  whose client steps the real page runs, against the host's server steps, and wrong words.

## Also: no capital to start a code

The fields a code or line is typed in (welcome sign-in, Settings › You's sign-in and recovery, signing in after signing
out, Add workspace's link) say `autocapitalize="off"` and `autocorrect="off"`: an iPhone's keyboard started them with
Shift on.

## Found in the Simulator (2026-12-08)

A phone with no workspace yet shows its words from the hub itself (`personHost`, 0410), which was not given the render
page's steps: the offer failed at once (OPAQUE with no WebAssembly), its state `cancelled`, and the computer typing the
words found no one offering them. The hub's own identity routes are given them now, as each workspace's host is.

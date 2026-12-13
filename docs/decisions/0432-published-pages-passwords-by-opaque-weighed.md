---
status: proposed
area: render
---
# 0432 · Published pages' passwords by OPAQUE, weighed

Weighs OPAQUE for [0268](0268-pages-published-from-a-server.md)'s step 2 (passwords on published pages) against the
check value 0268 plans. Would change *The link and the password* if taken.

**Status: proposed; recommends keeping 0268's plan.** The owner (2026-12-06) asked for a draft after OPAQUE was raised
for pairing words on the iPhone ([0430](0430-pairing-words-opaque-in-the-render-page.md)) and for an identity kept on
a server ([0431](0431-your-identity-kept-on-a-server-under-a-password.md)). The choice is the owner's.

## 0268's plan

The publishing device makes a check value from the password (scrypt, salted) and seals it to each of the workspace's
servers. A visitor types the password into a plain form; the server checks it against the check value and gives a
cookie for that page alone. Tries are limited as signing in is.

## By OPAQUE instead

The publishing device would make the page's own OPAQUE setup and register the password with it, playing both sides,
as a pairing offer does (0171), and seal the setup and the record to each server where 0268 seals the check value. A
visitor's browser would log in by OPAQUE (the password page a small page of Kuraa's, as the reader page of step 4 is),
and the server give the cookie once the client's finish proves the password.

**What it adds**

- **The password never reaches the server**, not even inside HTTPS. With the check value, the server reads it at each
  try: its memory, a log, or a proxy or CDN in front of it that ends HTTPS (some operators put one there) can see it.
  People reuse passwords, and a visitor's is a stranger's.
- Little else. After a break-in, the record is guessed offline at its stretching's cost, as the check value is at
  scrypt's. And the server renders the page from its own copy of the workspace and serves it (servers are trusted with
  everything, [0110](0110-the-owner-reads-everything.md)), so OPAQUE's export key could not keep the page from the
  server: there is nothing to seal away from it.

**What it costs**

- **Script on the password page.** A plain form works with script off and on any browser; OPAQUE needs the page's
  script, the library (some 430 KB, WebAssembly) and a policy allowing WebAssembly (`'wasm-unsafe-eval'`) on that page.
  The published document's own frame stays sandboxed either way.
- **A second or so to open a page on a phone**, the stretching run in the visitor's browser, where scrypt runs on the
  server.
- **More code on the server and the page** than a form and a scrypt check, unless 0431 has brought the server's side
  already.

## Recommendation

Keep 0268's plan for step 2: the page's password guards a page the server holds in full anyway, a form needs nothing of
the visitor's browser, and the gain (the password unseen by the server and anything in front of it) is real but small.
Take OPAQUE instead if the owner wants that gain, or once 0431 is built and the server runs OPAQUE already, when the
cost is mostly the visitor's download.

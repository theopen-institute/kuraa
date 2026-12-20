---
status: done
area: components
---
# 0524 · Components read the host through the page's cache

<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->
> Changed by [0970](0970-a-lost-device-looked-for-in-a-moment.md).
<!-- /made -->

> Asked for by the owner (2026-12-08). Carries [0363](0363-settings-reads-on-tanstack-query.md)'s rule, as
> [0497](0497-libraries-review-2026-12-08.md) kept it ("a part that reads a host anew uses `useForApi`"), to components'
> page parts, which cannot import the client. Weighed against [0350](0350-the-reviews-library-rows-weighed.md) (a
> dependency taken where it saves more than it costs) and [0426](0426-every-component-sealed.md) (sealed: nothing
> reached through a library's state shared by luck).

**Status: built.**

## What was

The core's parts read what they show of a host through TanStack Query (`useForApi`, `packages/client/src/forApi.ts`):
each answer kept under the host it is from, one ask for every part showing it, polling only while shown. Components
could not: TanStack Query was the client's, and a component imports only what the page shares. So seven of their pages
wrote their own: the Library's view, an item's page and a file's page, Devices' document page, a set's list, Search's
results and a saved search's list, each with a counter to drop an answer that came late, its own timers (two polled
without looking whether the page was hidden; two `setTimeout(…, 5_000)` after a device's marks were never cleared as the
page went), and, for the set, its own "one ask at a time, one more after". The Library's `loadLibrary` set its error
without the check its other reads had, so a failure for a library no longer shown was said over the one that was.

## What is built

- **feature-ui 0.5: `useForHost` and `useForHostPages`** (`packages/feature-ui/src/query.ts`), what a component's part
  reads of the host: `useForHost(key, ask, options)` gives `value`, `error`, `asking`, `placeholder`, `stale`,
  `answeredAt`, `load()` and `set(answer)`; `useForHostPages(key, (start) => …, { first, next })` the same for a list read
  a page at a time (TanStack's infinite query), `pages`, `hasMore`, `askingMore` and `more()`. Options: `pollMs` (a
  number, or from the last answer), `enabled`, `freshMs`, `whenShown` (asked again as the page is shown again), `keep`
  (the last answer shown while what is asked changes), `placeholder`. Their types are Vue's and their own: nothing of
  TanStack Query's is in feature-ui's declarations.
- **0363's rules, kept.** Each key is `['host', <the host the page shows>, 'part', …key]`: the core says which host the
  page shows (`showHost`, from the feature host, its api), so an answer from a workspace no longer shown lands under that
  one's key, never this one's (and `ctx.route` already refuses it, 0189's `WorkspaceChanged`). Never asked twice at once:
  the cache shares one ask between the parts showing it and between rounds; `load()` while asking asks once more after
  it, once for all who asked meanwhile (the set's rule, now everyone's). Polled only while something shows it and the
  page is not hidden (Query's interval, paused on `visibilitychange`). Where the page names no host (a test's), each Vue
  app is its own.
- **One copy of TanStack Query on the page.** `@tanstack/vue-query` is in the table of what is shared
  (`packages/host/shared-modules.json`), `page`, at the client's range, **`published: false`**: the app's build and
  feature-ui's shared build both leave it out and import it by name, so the page's import map gives one module, one
  `QueryClient` class and one set of observers. Not published: a component reads through feature-ui, never by importing
  Query, so Query's API is not part of what a component from elsewhere may rely on, and the next major of Query is the
  core's and feature-ui's to take, not every component's.
- **The page's cache, given by feature-ui, not by `provide`.** Each component mounts its own Vue app (`createApp` in its
  `mount`, in `FeatureMount` or a surface), which the client's `app.use(VueQueryPlugin)` never reaches, and a component's
  page part has no host of its own to key by. feature-ui, one shared module on the page, holds the page's `QueryClient`
  (`pageQueryClient()`) and the host shown: the client's `mountApp` installs that same client in its app, and its feature
  host says the host (`showHost(() => api.value)`). Both are in `@kuraa-writer/feature-ui/queries`, shared on the page,
  `published: false`: the core's to call, not a component's (lint's seal lets a component import only what is
  published). The client's `useForApi` stays as it was, its `hostKey` and `makeQueryClient` feature-ui's, so its keys
  and the components' number hosts alike and live in one cache.
- **The pages moved:**
  - *Library view*: the sources, the library's collections (polled every 2 s only while its copy is first made, now not
    while the page is hidden; its items and notes looked at again with it), its own notes, where the workspace cites, the
    linked notes, and the items, a page at a time by `useForHostPages` (the IntersectionObserver calls `more()`). The
    first page of a list going back to where it was (0429) asks as many as it showed, and asks as many again when the
    list is read again, so a list looked at again as files change no longer shrinks to one page under the person. Its
    error is the error of what is shown now (the staleness the others had, for `loadLibrary` too).
  - *Item page*: the item, its notes and the linked notes (one answer with the view's); the devices and every PDF link,
    keyed as Devices' (`['devices', 'pdf-links']`), one answer with a device's document page, polled every 30 s only
    while shown; the 5 s wait after a device's marks cleared as the page goes. A notes list read again that fails keeps
    the list (was so); only a read that has no answer yet says why.
  - *Device's document page*: the look for a changed notebook asks the library through `useForHost`, every minute while
    shown and at once on coming back (`whenShown`), and the device's sync and changes ask again; the pages are read
    again only where the library says the document changed, as before. The PDF's link and whether it is a library's file
    (read once) are the shared PDF links' and a query of their own; the 5 s wait cleared.
  - *Set*: the set and its documents, `useForHost` in place of its counter and its own "one more after"; the answers
    laid over the values being written, as before.
  - *Search*: the properties (fresh 15 s, asked again as typing goes on once older), the saved searches (put in place as
    a save returns them), and the results, by `useForHostPages`, the next page from the files listed. *Saved search
    list*: one `useForHost`.
  - *File page* stays as it was: a download, once, with its progress and stopped as its tab closes, nothing polled and
    nothing asked again; a cache would only hold the bytes.
- **Versions.** feature-ui 0.5.0 (`useForHost`, `useForHostPages` and their types, `@since feature-ui 0.5`). feature-ui
  is no kit in the compatibility check and no point a manifest names, so no manifest changes; library and search now
  depend on feature-ui, as sets and devices did.

## Weighed and not taken

- **Sharing `@tanstack/vue-query` as published**, for components to call `useQuery` themselves: the same one copy, but
  every component would key by hand (and could leave the host out), and Query's API, its options and its majors would
  be part of the contract. The helpers are about 200 lines, comments and all; they say the rules once.
- **The query client through `ctx`** (page-kit's context, or a `provide` in each component's app): a page-kit minor and
  a type of Query's in its declarations, or one more line in every `mount`, for what feature-ui, one copy on the page,
  holds already.

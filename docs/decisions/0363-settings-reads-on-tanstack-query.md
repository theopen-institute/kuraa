---
status: done
area: interface
---
# 0363 · What Settings reads of a host, on TanStack Query

> Follows the second review of the core (3 December 2026, kept outside the repository): its row on *"polling,
> stale-answer guards, de-duplication and optimistic updates in about 10 places … @tanstack/vue-query"*, which its
> suggested order left *"for when there is a reason"*.

**Status: built.** The owner: *"finish everything that's left"*.

## What was there

The client read what Settings shows of the workspace's host with two helpers of its own: `useForApi` (a host's syncs,
credentials and styles, asked again when another workspace is shown, an answer from the one before dropped by a guard)
and `usePolling` / `usePeers` (the syncs and the devices and people, read every 3 s while shown, the peers once for
every section showing them, by a shared map counting who was looking). Each was a piece of what a query cache does.

## What is built

- **@tanstack/vue-query 5** (Query's Vue adapter, about 11 KB compressed in the page), installed with the app
  (`mountApp`): one cache, nothing asked again on its own (a window focused, the network back), no error tried again.
- **Each answer kept under the host it is from** (`forApi.ts`: a number for each workspace's api, and what was asked):
  an answer from a workspace no longer shown goes to that workspace's place, never to the one shown, so no guard is
  needed; shown again within a minute, its last answer is there at once.
- **Asked once for every part showing it**: the devices and people for the Devices section and a member's view, the
  syncs for Settings › Components and the sync's own subpanel, one answer for both.
- **Polled while shown**: the peers and the syncs every 3 s while a part shows them, not once nothing does.
- A sync changed here (a target added or removed) is put in place as the host returned it, for every part showing
  it, until the next round reads it.
- `usePolling` and the shared map are gone; `useForApi` and `usePeers` keep their names, on Query.

## What stays as it was, and why

The review counted about forty guards; those left are not reads that a cache would keep:

- **Writes whose answer is dropped if the workspace changed meanwhile** (a new file, a rename, a sync now): Query's
  mutations would not drop them any more than the guard does.
- **The open workspace's own state** (its list of workspaces, its file tree, who may open a pane, its sync state,
  its theme), kept up to date by the change feed (0204) and changed by what is done in the page: a store each, which
  a query cache would only sit beside.
- **Your settings' changes made before the hub answers** (`you.ts`): what the review called Query's optimistic-update
  recipe is that, and also saved in the browser and told to each feature whose settings changed; a mutation's
  `onMutate` would hold only part of it.

A part that reads a host anew (a component's settings, a list) uses `useForApi`.

*Since [0524](0524-components-read-the-host-through-the-pages-cache.md):* a component's part, which cannot import the
client, reads through feature-ui's `useForHost`, on the same cache, under the host the page shows.

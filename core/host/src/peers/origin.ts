// What a fork's data is named by (1068). A fork has an ID of its own, and goes on from data another workspace wrote:
// its private paths are hashed with that one's ID, and its history sealed as that one's. What is written in a fork is
// named by the same, so that the two halves of its history are one.
import type { ForkedFrom } from './policyOps.js';

/** The first workspace of a fork's line, or its own ID (1068): what the paths and spaces written before it was forked are named by, in it as in the first. */
export const originOf = (workspace: string, forks: readonly ForkedFrom[] | undefined): string => forks?.[0]?.workspace ?? workspace;

/** As originOf, by what the copy's settings say of it: for what asks before the policy is read (the sealed histories' names). */
export const originHere = (ws: { id: string; forkedFrom: string | null }): string => ws.forkedFrom ?? ws.id;

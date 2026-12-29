// Your changes that were not kept (0072, 1084), said once on this browser: over the page, wherever you are in the
// workspace, and above the document they were made in. Seen in one place, they are seen in the other.
import { ref } from 'vue';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import type { NotKeptFile } from './api.js';

const seenKey = (commit: string) => `kuraa.notKept.${commit}`;
/** Counted as one is seen, for what is drawn from the browser's storage. */
const seenNow = ref(0);

/** Whether a change not kept, by its commit, has been seen here. */
export function isSeen(commit: string): boolean {
  void seenNow.value;
  return !!browserStorage().local.get(seenKey(commit));
}

export function seen(...commits: string[]): void {
  for (const c of commits) browserStorage().local.set(seenKey(c), '1');
  seenNow.value++;
}

/** The files with a change not kept that has not been seen here. */
export const unseenOf = (files: readonly NotKeptFile[]): NotKeptFile[] => files.filter((f) => f.commits.some((c) => !isSeen(c)));

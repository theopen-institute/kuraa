// What each host's change feed says the changes of besides files (0622: its devices and people, your backups, the
// downloads), as its `ready` named them: what reads those of it reads them again as the feed says they changed, and every
// few seconds only where it does not (a host of an earlier release, 0204: clients and hosts of other versions meet).
import { ref } from 'vue';
import type { FeedTopic } from './changes.js';

const said = new WeakMap<object, ReadonlySet<FeedTopic>>();
/** Goes up as any host's is said: what reads `fedBy` reads it again. */
const version = ref(0);

/** What a host's feed said it says, as it let the page in. */
export function feedSays(host: object, says: readonly FeedTopic[]): void {
  said.set(host, new Set(says));
  version.value++;
}

/** Whether a host's feed says the changes of `what` (reactive). */
export function fedBy(host: object | null | undefined, what: FeedTopic): boolean {
  void version.value;
  return !!host && !!said.get(host)?.has(what);
}

/**
 * How often to read `what` again, where its host's feed says its changes (`fed`) and where it does not (`polled`: as a
 * function, as often as it says each time).
 */
export function pollUnlessFed(host: () => object | null | undefined, what: FeedTopic, polled: number | (() => number), fed: number | false = false): () => number | false {
  return () => (fedBy(host(), what) ? fed : typeof polled === 'function' ? polled() : polled);
}

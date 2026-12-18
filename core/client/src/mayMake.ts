// Whether you may make a file in a folder (0508): by the rules there, as the host says. Someone who only reads the
// workspace (not among those chosen to change it), or a folder whose permission names others, is not offered ＋, and
// what would make a file there (New file, New folder, files dropped or added) says so rather than making what no one
// else would keep. Until the host has said, and where the workspace is not shared (no rules), you may. Asked of the host
// as queries (hostQueries.ts), one for each folder.
import { computed, watch, type Ref } from 'vue';
import { useMayMakeQueries } from './hostQueries.js';
import { useShellState } from './shellState.js';

/** The window's shared state (0635) gives the rest: the host, whether the device saves its battery (0389: asked again less often). */
export interface MayMakeContext {
  /** Where ＋ makes a new document now ('' the top): asked as it changes. */
  folder: Readonly<Ref<string>>;
  /** Whether the workspace may sync with other devices (not known yet, or does): with none, it has no rules. */
  shared: Readonly<Ref<boolean>>;
  /** Goes up as the history moves: asked again. */
  historyKey: Readonly<Ref<number>>;
  /**
   * A copy still waiting for its history (0846): nothing is made in it until that has come (no blank page, no ＋), as
   * whatever were typed would be kept and written into the workspace once it came (the trial of 0868: a stray note).
   */
  waiting?: Readonly<Ref<boolean>>;
}

export function useMayMake(ctx: MayMakeContext) {
  const { api, savingBattery } = useShellState();
  // Rules come from other devices too: where ＋ is, asked again now and then, as who may change a file is (paneAccess.ts).
  const queries = useMayMakeQueries({ api, folder: ctx.folder, shared: ctx.shared, savingBattery });
  /** Whether you may make a file where ＋ makes one. */
  const here = computed(() => !ctx.waiting?.value && (!ctx.shared.value || queries.here.value !== false));

  /** Whether you may make a file in a folder: asked of the host, what it said kept a while; yes where it cannot say. */
  async function mayMakeIn(folder: string): Promise<boolean> {
    if (ctx.waiting?.value) return false;
    if (!ctx.shared.value) return true;
    try {
      return await queries.mayMakeIn(folder);
    } catch {
      // Not answered (offline, say): offered; the host keeps only what you may change, whatever is made here.
      return true;
    }
  }
  watch(ctx.historyKey, () => queries.load());

  return { here, mayMakeIn };
}
